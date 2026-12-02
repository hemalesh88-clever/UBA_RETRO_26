import { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  adminCorrectStudentGoodsOrder,
  adminUpdateStudent,
  getAllSportsAdmin,
  getAllStudents,
  getTeamsByStatus,
} from '../../lib/firestore';
import {
  OFFICIAL_GOODS_CATALOG,
  formatGoodsSummary,
  type PurchasedGoodItem,
} from '../../data/officialGoods';
import { useAppStore, DEPARTMENT_OPTIONS, type SportData, type StudentProfile, type TeamData } from '../../store/appStore';
import AdminLayout from '../../components/layout/AdminLayout';
import StructuredSearchInput from '../../components/ui/StructuredSearchInput';
import {
  Edit2,
  X,
  Check,
  Loader2,
  ChevronLeft,
  ChevronRight,
  ShoppingBag,
  ShieldAlert,
} from 'lucide-react';
import { formatDate, formatStudentAcademic, getSportName } from '../../utils/helpers';
import toast from 'react-hot-toast';

const PAGE_SIZE = 25;

export default function AdminStudents() {
  const { user } = useAppStore();
  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [sports, setSports] = useState<SportData[]>([]);
  const [teams, setTeams] = useState<TeamData[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [filterSport, setFilterSport] = useState('all');
  const [filterTeam, setFilterTeam] = useState<'all' | 'assigned' | 'unassigned'>('all');
  const [sortBy, setSortBy] = useState<'date' | 'name' | 'roll'>('date');
  const [page, setPage] = useState(1);

  const [selectedStudent, setSelectedStudent] = useState<StudentProfile | null>(null);
  const [editForm, setEditForm] = useState<Partial<StudentProfile>>({});
  const [saving, setSaving] = useState(false);

  // Controlled audited goods correction state
  const [showGoodsCorrection, setShowGoodsCorrection] = useState(false);
  const [correctionMap, setCorrectionMap] = useState<
    Record<string, { selected: boolean; quantity: number; variant: string }>
  >({});
  const [correctionRef, setCorrectionRef] = useState('');
  const [correctionReason, setCorrectionReason] = useState('');
  const [correctingGoods, setCorrectingGoods] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [sRes, spRes, tRes] = await Promise.all([
        getAllStudents(2000, undefined, true),
        getAllSportsAdmin(),
        getTeamsByStatus(undefined, true),
      ]);
      setStudents(sRes.students);
      setSports(spRes);
      setTeams(tRes);
    } catch {
      toast.error('Failed to load student records');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    Promise.all([getAllStudents(2000), getAllSportsAdmin(), getTeamsByStatus()])
      .then(([sRes, spRes, tRes]) => {
        if (!active) return;
        setStudents(sRes.students);
        setSports(spRes);
        setTeams(tRes);
      })
      .catch(() => {
        if (active) toast.error('Failed to load student records');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const teamMap = useMemo(() => {
    const map = new Map<string, TeamData>();
    teams.forEach((t) => map.set(t.id, t));
    return map;
  }, [teams]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students
      .filter((s) => {
        const matchSearch =
          !q ||
          s.name.toLowerCase().includes(q) ||
          s.email.toLowerCase().includes(q) ||
          s.mobile.includes(q) ||
          (s.department || '').toLowerCase().includes(q) ||
          s.rollNumber.toLowerCase().includes(q);
        const matchSport = filterSport === 'all' || s.selectedSport === filterSport;
        const matchTeam =
          filterTeam === 'all' || (filterTeam === 'assigned' ? Boolean(s.teamId) : !s.teamId);
        return matchSearch && matchSport && matchTeam;
      })
      .sort((a, b) => {
        if (sortBy === 'name') return a.name.localeCompare(b.name);
        if (sortBy === 'roll') return a.rollNumber.localeCompare(b.rollNumber);
        return new Date(b.registrationDate).getTime() - new Date(a.registrationDate).getTime();
      });
  }, [students, search, filterSport, filterTeam, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginated = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const openStudentModal = (student: StudentProfile) => {
    setSelectedStudent(student);
    setEditForm({
      name: student.name,
      mobile: student.mobile,
      className: student.className,
      department: student.department || '',
      section: student.section,
      rollNumber: student.rollNumber,
      selectedSport: student.selectedSport,
      status: student.status,
    });
    const existingById = new Map((student.purchasedGoods || []).map((g) => [g.id, g]));
    setCorrectionMap(
      Object.fromEntries(
        OFFICIAL_GOODS_CATALOG.map((item) => {
          const hit = existingById.get(item.id);
          return [
            item.id,
            {
              selected: Boolean(hit),
              quantity: hit ? Math.min(item.maxQuantity, Math.max(1, hit.quantity)) : 1,
              variant: hit?.variant && item.variants.includes(hit.variant)
                ? hit.variant
                : item.variants[0] || 'Standard',
            },
          ];
        })
      )
    );
    setCorrectionRef(student.goodsPurchaseRef || '');
    setCorrectionReason('');
    setShowGoodsCorrection(false);
  };

  const handleCorrectGoodsOrder = async () => {
    if (!selectedStudent || !user) return;
    const chosen: PurchasedGoodItem[] = OFFICIAL_GOODS_CATALOG.filter(
      (item) => correctionMap[item.id]?.selected
    ).map((item) => ({
      id: item.id,
      name: item.name,
      quantity: Math.min(item.maxQuantity, Math.max(1, correctionMap[item.id]?.quantity || 1)),
      variant: correctionMap[item.id]?.variant || item.variants[0] || 'Standard',
    }));

    if (chosen.length === 0) {
      toast.error('Select at least one official good before re-issuing.');
      return;
    }
    if (correctionReason.trim().length < 5) {
      toast.error('Enter an audit reason (minimum 5 characters) for this correction.');
      return;
    }
    if (
      !window.confirm(
        `Revoke any prior Goods QR for ${selectedStudent.name} (${selectedStudent.rollNumber}) and issue a corrected E-Pass? This action is logged immutably.`
      )
    ) {
      return;
    }

    setCorrectingGoods(true);
    try {
      await adminCorrectStudentGoodsOrder(
        selectedStudent.uid,
        chosen,
        correctionRef,
        correctionReason,
        user.uid
      );
      toast.success('Goods order corrected, previous QR revoked, and audit logged!');
      setSelectedStudent(null);
      await loadData();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Unable to correct goods order');
    } finally {
      setCorrectingGoods(false);
    }
  };

  const saveStudentChanges = async () => {
    if (!selectedStudent || !user) return;
    if (
      selectedStudent.status === 'active' &&
      editForm.status === 'inactive' &&
      !window.confirm(
        `Deactivate student account for ${selectedStudent.name} (${selectedStudent.rollNumber})? They will be blocked from team or QR operations.`
      )
    ) {
      return;
    }
    setSaving(true);
    try {
      const payload: Partial<StudentProfile> = { ...editForm };
      const trimmedDept = payload.department?.trim();
      if (trimmedDept) {
        payload.department = trimmedDept;
      } else {
        delete payload.department;
      }
      await adminUpdateStudent(selectedStudent.uid, payload, user.uid);
      toast.success('Student record updated & logged');
      setSelectedStudent(null);
      await loadData();
    } catch {
      toast.error('Failed to update student record');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-forest uppercase">
              Student Management
            </h1>
            <p className="text-charcoal-muted text-sm">
              {filtered.length} matching records out of {students.length} total registered students
            </p>
          </div>
        </div>

        {/* Real-Time KPI Summary Bar */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: 'Total Students', value: students.length, color: 'text-forest' },
            { label: 'In Teams', value: students.filter((s) => Boolean(s.teamId)).length, color: 'text-success' },
            { label: 'Unassigned', value: students.filter((s) => !s.teamId).length, color: 'text-gold-ink' },
            { label: 'Matching View', value: filtered.length, color: 'text-charcoal' },
          ].map((stat) => (
            <div key={stat.label} className="rounded-2xl">
              <div className="stat-card py-3 px-4">
                <div className="text-[11px] text-charcoal-muted uppercase tracking-wider font-medium">{stat.label}</div>
                <div className={`font-display text-2xl font-bold ${stat.color}`}>
                  {loading ? '—' : stat.value}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Structured Search & Filters Toolbar */}
        <div className="card p-3 sm:p-4">
          <div className="grid grid-cols-2 lg:grid-cols-12 gap-2.5 sm:gap-3 items-center">
            <div className="col-span-2 lg:col-span-5">
              <StructuredSearchInput
                value={search}
                onChange={(val) => {
                  setSearch(val);
                  setPage(1);
                }}
                placeholder="Search name, email, roll, mobile..."
                ariaLabel="Search students"
              />
            </div>

            <div className="col-span-1 lg:col-span-3">
              <select
                value={filterSport}
                onChange={(e) => {
                  setFilterSport(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter students by sport"
                className="input-field h-10 sm:h-11 py-1.5 text-xs sm:text-sm"
              >
                <option value="all">All Sports</option>
                {sports.map((sp) => (
                  <option key={sp.id} value={sp.id}>{sp.name}</option>
                ))}
              </select>
            </div>

            <div className="col-span-1 lg:col-span-2">
              <select
                value={filterTeam}
                onChange={(e) => {
                  setFilterTeam(e.target.value as 'all' | 'assigned' | 'unassigned');
                  setPage(1);
                }}
                aria-label="Filter students by team state"
                className="input-field h-10 sm:h-11 py-1.5 text-xs sm:text-sm"
              >
                <option value="all">All Team States</option>
                <option value="assigned">Assigned to Team</option>
                <option value="unassigned">Unassigned Only</option>
              </select>
            </div>

            <div className="col-span-2 lg:col-span-2">
              <select
                value={sortBy}
                onChange={(e) => {
                  setSortBy(e.target.value as 'date' | 'name' | 'roll');
                  setPage(1);
                }}
                aria-label="Sort students"
                className="input-field h-10 sm:h-11 py-1.5 text-xs sm:text-sm"
              >
                <option value="date">Sort: Latest Registered</option>
                <option value="name">Sort: Name (A–Z)</option>
                <option value="roll">Sort: Roll Number</option>
              </select>
            </div>
          </div>
        </div>

        {/* Mobile Cards (2 per row) */}
        <div className="md:hidden grid grid-cols-2 gap-2.5 sm:gap-3">
          {loading ? (
            <div className="col-span-2 card text-center py-8 text-charcoal-muted text-sm">Loading student records...</div>
          ) : paginated.length === 0 ? (
            <div className="col-span-2 card text-center py-8 text-charcoal-muted text-sm">No students match your filters</div>
          ) : (
            paginated.map((s) => {
              const team = s.teamId ? teamMap.get(s.teamId) : undefined;
              return (
                <div key={s.uid} className="card p-3 flex flex-col justify-between gap-2 min-w-0">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-start justify-between gap-1.5">
                      <div className="font-semibold text-xs sm:text-sm text-forest truncate">{s.name}</div>
                      <button
                        type="button"
                        onClick={() => openStudentModal(s)}
                        aria-label={`Edit ${s.name}`}
                        className="w-7 h-7 rounded-full border border-stone-dark text-forest hover:bg-forest hover:text-cream inline-flex items-center justify-center flex-shrink-0 transition-colors"
                      >
                        <Edit2 className="w-3 h-3" />
                      </button>
                    </div>
                    <div className="text-[11px] font-mono text-gold-ink font-semibold truncate">{s.rollNumber}</div>
                    <div className="text-[11px] text-charcoal-muted truncate">{formatStudentAcademic(s)}</div>
                    <div className="text-[11px] font-medium text-charcoal truncate">{getSportName(s.selectedSport, sports)}</div>
                  </div>
                  <div className="flex items-center justify-between gap-1 pt-1.5 border-t border-stone text-[10px]">
                    <span className="font-mono text-charcoal-muted truncate">{s.mobile}</span>
                    {team ? (
                      <span className="badge badge-green text-[9px] truncate max-w-[82px]">{team.name}</span>
                    ) : (
                      <span className="badge badge-stone text-[9px]">Unassigned</span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block card overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="border-b border-stone">
                <tr>
                  <th className="table-header">Student</th>
                  <th className="table-header">Mobile</th>
                  <th className="table-header">Class & Roll</th>
                  <th className="table-header">Sport</th>
                  <th className="table-header">Team & Role</th>
                  <th className="table-header">Status</th>
                  <th className="table-header">Registered</th>
                  <th className="table-header text-right">Edit</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={8} className="table-cell text-center py-12 text-charcoal-muted">
                      Loading student records...
                    </td>
                  </tr>
                ) : paginated.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="table-cell text-center py-12 text-charcoal-muted">
                      No students match your filters
                    </td>
                  </tr>
                ) : (
                  paginated.map((s) => {
                    const team = s.teamId ? teamMap.get(s.teamId) : undefined;
                    return (
                      <tr key={s.uid} className="table-row">
                        <td className="table-cell">
                          <div className="font-semibold text-charcoal">{s.name}</div>
                          <div className="text-xs text-charcoal-muted">{s.email}</div>
                        </td>
                        <td className="table-cell font-mono text-xs">{s.mobile}</td>
                        <td className="table-cell">
                          <div className="text-charcoal text-xs">{formatStudentAcademic(s)}</div>
                          <div className="font-mono text-xs text-gold-ink font-semibold">{s.rollNumber}</div>
                        </td>
                        <td className="table-cell">{getSportName(s.selectedSport, sports)}</td>
                        <td className="table-cell">
                          {team ? (
                            <div>
                              <div className="text-charcoal text-xs font-medium">{team.name}</div>
                              <div className="text-[11px] text-forest font-semibold capitalize">
                                {s.teamRole} · {team.code}
                              </div>
                            </div>
                          ) : (
                            <span className="badge badge-stone">Unassigned</span>
                          )}
                        </td>
                        <td className="table-cell">
                          <span className={`badge ${s.status === 'active' ? 'badge-green' : 'badge-terracotta'}`}>
                            {s.status}
                          </span>
                        </td>
                        <td className="table-cell text-xs text-charcoal-muted">
                          {formatDate(s.registrationDate)}
                        </td>
                        <td className="table-cell text-right">
                          <button
                            type="button"
                            onClick={() => openStudentModal(s)}
                            aria-label={`Edit ${s.name}`}
                            className="p-2 rounded-lg text-charcoal-muted hover:text-forest hover:bg-forest/10 transition-colors"
                            title="Inspect & Edit Student"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="px-4 py-3 border-t border-stone flex items-center justify-between text-xs text-charcoal-muted">
              <span>
                Page {safePage} of {totalPages}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage(Math.max(1, safePage - 1))}
                  className="btn-secondary py-1.5 px-3 min-h-[34px] text-xs disabled:opacity-40"
                >
                  <ChevronLeft className="w-4 h-4" /> Prev
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage(Math.min(totalPages, safePage + 1))}
                  className="btn-secondary py-1.5 px-3 min-h-[34px] text-xs disabled:opacity-40"
                >
                  Next <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Edit Student Modal */}
      <AnimatePresence>
        {selectedStudent && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-charcoal/70 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Edit Student Record"
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="card max-w-lg w-full border-stone shadow-2xl"
            >
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="font-display text-xl font-bold text-forest uppercase">
                    Edit Student Record
                  </h2>
                  <p className="text-xs text-charcoal-muted">{selectedStudent.email}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedStudent(null)}
                  aria-label="Close modal"
                  className="p-1.5 text-charcoal-muted hover:text-forest rounded-lg"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="label">Full Name</label>
                  <input
                    value={editForm.name || ''}
                    onChange={(e) => setEditForm((f) => ({ ...f, name: e.target.value }))}
                    className="input-field"
                  />
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="label">Class</label>
                    <input
                      value={editForm.className || ''}
                      onChange={(e) => setEditForm((f) => ({ ...f, className: e.target.value }))}
                      className="input-field"
                    />
                  </div>
                  <div>
                    <label className="label">Department</label>
                    <input
                      list="dept-suggestions"
                      value={editForm.department || ''}
                      onChange={(e) => setEditForm((f) => ({ ...f, department: e.target.value }))}
                      className="input-field"
                      placeholder="e.g. CSE"
                    />
                    <datalist id="dept-suggestions">
                      {DEPARTMENT_OPTIONS.filter((d) => d !== 'Other').map((d) => (
                        <option key={d} value={d} />
                      ))}
                    </datalist>
                  </div>
                  <div>
                    <label className="label">Section</label>
                    <input
                      value={editForm.section || ''}
                      onChange={(e) => setEditForm((f) => ({ ...f, section: e.target.value }))}
                      className="input-field"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="label">Mobile</label>
                    <input
                      value={editForm.mobile || ''}
                      onChange={(e) => setEditForm((f) => ({ ...f, mobile: e.target.value }))}
                      className="input-field"
                    />
                  </div>
                  <div>
                    <label className="label">Account Status</label>
                    <select
                      value={editForm.status || 'active'}
                      onChange={(e) =>
                        setEditForm((f) => ({ ...f, status: e.target.value as 'active' | 'inactive' }))
                      }
                      className="input-field"
                    >
                      <option value="active">Active</option>
                      <option value="inactive">Inactive</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="label">Selected Sport</label>
                  <select
                    value={editForm.selectedSport || ''}
                    onChange={(e) => setEditForm((f) => ({ ...f, selectedSport: e.target.value }))}
                    className="input-field"
                  >
                    {sports.map((sp) => (
                      <option key={sp.id} value={sp.id}>{sp.name}</option>
                    ))}
                  </select>
                </div>

                {selectedStudent.extraFields &&
                  Object.keys(selectedStudent.extraFields).length > 0 && (
                    <div className="p-3 bg-cream border border-stone rounded-xl text-xs space-y-1">
                      <div className="text-gold-ink font-semibold uppercase">Sport Specifications</div>
                      {Object.entries(selectedStudent.extraFields).map(([k, v]) => (
                        <div key={k} className="flex justify-between">
                          <span className="text-charcoal-muted capitalize">{k}:</span>
                          <span className="text-charcoal font-medium">{v}</span>
                        </div>
                      ))}
                    </div>
                  )}

                {/* Controlled & Audited Goods Correction Panel */}
                <div className="p-3.5 bg-cream border border-gold/40 rounded-xl space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-bold uppercase tracking-wider text-forest flex items-center gap-1.5">
                        <ShoppingBag className="w-3.5 h-3.5 text-gold-ink" /> Official Goods &amp; QR Pass
                      </div>
                      <div className="text-[11px] text-charcoal-muted truncate mt-0.5">
                        {selectedStudent.purchasedGoods?.length
                          ? formatGoodsSummary(selectedStudent.purchasedGoods)
                          : 'No goods E-Pass issued yet'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowGoodsCorrection((prev) => !prev)}
                      className="btn-secondary text-[11px] py-1.5 px-2.5 flex-shrink-0"
                    >
                      {showGoodsCorrection ? 'Hide Correction' : 'Correct Goods'}
                    </button>
                  </div>

                  {showGoodsCorrection && (
                    <div className="pt-3 border-t border-stone space-y-3">
                      <div className="flex items-start gap-2 p-2.5 rounded-lg bg-gold/15 border border-gold/40 text-[11px] text-gold-ink">
                        <ShieldAlert className="w-4 h-4 flex-shrink-0 mt-0.5" />
                        <span>
                          Controlled admin override: revokes prior Student Goods QR (if active), mints a fresh cryptographic pass, and logs the reason.
                        </span>
                      </div>

                      <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                        {OFFICIAL_GOODS_CATALOG.map((item) => {
                          const st = correctionMap[item.id] || {
                            selected: false,
                            quantity: 1,
                            variant: item.variants[0] || 'Standard',
                          };
                          return (
                            <div
                              key={item.id}
                              className="p-2 rounded-lg bg-cream-surface border border-stone flex flex-wrap items-center justify-between gap-2 text-xs"
                            >
                              <label className="flex items-center gap-2 cursor-pointer flex-1 min-w-[140px]">
                                <input
                                  type="checkbox"
                                  checked={st.selected}
                                  onChange={(e) =>
                                    setCorrectionMap((prev) => ({
                                      ...prev,
                                      [item.id]: { ...st, selected: e.target.checked },
                                    }))
                                  }
                                />
                                <span className="font-semibold text-forest">{item.name}</span>
                              </label>
                              {st.selected && (
                                <div className="flex items-center gap-1.5">
                                  <select
                                    value={st.variant}
                                    onChange={(e) =>
                                      setCorrectionMap((prev) => ({
                                        ...prev,
                                        [item.id]: { ...st, variant: e.target.value },
                                      }))
                                    }
                                    aria-label={`${item.name} correction option`}
                                    className="input-field py-1 px-2 text-[11px] min-h-[30px] w-auto"
                                  >
                                    {item.variants.map((v) => (
                                      <option key={v} value={v}>
                                        {v}
                                      </option>
                                    ))}
                                  </select>
                                  {item.maxQuantity === 1 ? (
                                    <span className="font-mono text-[11px] font-bold text-forest px-1.5">
                                      ×1
                                    </span>
                                  ) : (
                                    <select
                                      value={st.quantity}
                                      onChange={(e) =>
                                        setCorrectionMap((prev) => ({
                                          ...prev,
                                          [item.id]: { ...st, quantity: Number(e.target.value) },
                                        }))
                                      }
                                      aria-label={`${item.name} correction qty`}
                                      className="input-field py-1 px-2 text-[11px] min-h-[30px] w-auto"
                                    >
                                      {Array.from({ length: item.maxQuantity }, (_, idx) => idx + 1).map((n) => (
                                        <option key={n} value={n}>
                                          ×{n}
                                        </option>
                                      ))}
                                    </select>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          value={correctionRef}
                          onChange={(e) => setCorrectionRef(e.target.value)}
                          placeholder="Receipt Ref (optional)"
                          maxLength={80}
                          className="input-field py-1.5 px-2.5 text-xs min-h-[36px] font-mono"
                        />
                        <input
                          value={correctionReason}
                          onChange={(e) => setCorrectionReason(e.target.value)}
                          placeholder="Mandatory audit reason (min 5 chars) *"
                          maxLength={300}
                          className="input-field py-1.5 px-2.5 text-xs min-h-[36px]"
                        />
                      </div>

                      <button
                        type="button"
                        onClick={handleCorrectGoodsOrder}
                        disabled={correctingGoods}
                        className="btn-primary w-full py-2 text-xs"
                      >
                        {correctingGoods ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Check className="w-3.5 h-3.5" />
                        )}
                        Revoke Prior &amp; Issue Corrected Goods QR
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex gap-3 mt-6 pt-4 border-t border-stone">
                <button
                  type="button"
                  onClick={() => setSelectedStudent(null)}
                  className="btn-secondary flex-1 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={saveStudentChanges}
                  disabled={saving}
                  className="btn-primary flex-1 text-sm"
                >
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                  Save Changes
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </AdminLayout>
  );
}
