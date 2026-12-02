import { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  getAllSportsAdmin,
  getAllSports,
  getAllStudents,
  getTeamsByStatus,
  createSport,
  updateSport,
  deleteSport,
  initializeDefaultSports,
} from '../../lib/firestore';
import {
  useAppStore,
  type CustomSportField,
  type SportData,
  type SportDiscipline,
} from '../../store/appStore';
import { OFFICIAL_TOTAL_SPORTS_COUNT } from '../../data/officialSports';
import { getSportCategoryLabel, getSportFallbackImage, getSportImage } from '../../utils/helpers';
import AdminLayout from '../../components/layout/AdminLayout';
import StructuredSearchInput from '../../components/ui/StructuredSearchInput';
import {
  Plus,
  Edit2,
  Trash2,
  Loader2,
  X,
  Check,
  Sparkles,
  Users,
  Settings2,
} from 'lucide-react';
import toast from 'react-hot-toast';

const emptySport: Omit<SportData, 'id'> = {
  name: '',
  description: '',
  imageUrl: '',
  teamCapacity: 2,
  participationModel: 'team',
  category: 'outdoor',
  customFields: [],
  disciplines: [],
  equipmentRequirements: '',
  active: true,
  displayOrder: 99,
};

export default function AdminSports() {
  const { user, setSports: setGlobalSports } = useAppStore();
  const [sports, setSports] = useState<SportData[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<SportData | null>(null);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState<Omit<SportData, 'id'>>(emptySport);
  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'active' | 'outdoor' | 'indoor' | 'inactive'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sportCounts, setSportCounts] = useState<Map<string, { registrations: number; teams: number }>>(
    () => new Map()
  );

  // New custom field draft
  const [newFieldLabel, setNewFieldLabel] = useState('');
  const [newFieldType, setNewFieldType] = useState<'text' | 'select' | 'number'>('text');
  const [newFieldRequired, setNewFieldRequired] = useState(true);
  const [newFieldOptions, setNewFieldOptions] = useState('');

  // Configurable discipline draft (for multi-discipline sports like Athletics)
  const [newDiscName, setNewDiscName] = useState('');
  const [newDiscType, setNewDiscType] = useState('Track');
  const [newDiscModel, setNewDiscModel] = useState<'individual' | 'team'>('individual');
  const [newDiscMax, setNewDiscMax] = useState(1);
  const [newDiscRequiredInfo, setNewDiscRequiredInfo] = useState('');

  const buildCounts = (
    studentsList: Array<{ selectedSport: string }>,
    teamsList: Array<{ sportId: string; status: string }>
  ) => {
    const map = new Map<string, { registrations: number; teams: number }>();
    studentsList.forEach((s) => {
      const entry = map.get(s.selectedSport) || { registrations: 0, teams: 0 };
      entry.registrations += 1;
      map.set(s.selectedSport, entry);
    });
    teamsList
      .filter((t) => t.status !== 'disbanded')
      .forEach((t) => {
        const entry = map.get(t.sportId) || { registrations: 0, teams: 0 };
        entry.teams += 1;
        map.set(t.sportId, entry);
      });
    return map;
  };

  const fetchSports = async (showSpinner = true) => {
    if (showSpinner) setLoading(true);
    try {
      const [allAdmin, activePublic, studentsRes, teamsRes] = await Promise.all([
        getAllSportsAdmin(),
        getAllSports(),
        getAllStudents(5000, undefined, true),
        getTeamsByStatus(undefined, true),
      ]);
      setSports(allAdmin);
      setSportCounts(buildCounts(studentsRes.students, teamsRes));
      if (activePublic.length > 0) {
        setGlobalSports(activePublic);
      }
    } catch {
      toast.error('Failed to load sports');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    Promise.all([
      getAllSportsAdmin(),
      getAllSports(),
      getAllStudents(5000),
      getTeamsByStatus(),
    ])
      .then(([allAdmin, activePublic, studentsRes, teamsRes]) => {
        if (!active) return;
        setSports(allAdmin);
        setSportCounts(buildCounts(studentsRes.students, teamsRes));
        if (activePublic.length > 0) {
          setGlobalSports(activePublic);
        }
      })
      .catch(() => {
        if (active) toast.error('Failed to load sports');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [setGlobalSports]);

  const openEdit = (sport: SportData) => {
    setEditing(sport);
    setForm({
      name: sport.name,
      description: sport.description,
      imageUrl: sport.imageUrl,
      teamCapacity: sport.teamCapacity,
      participationModel: sport.participationModel || 'team',
      category: sport.category || 'outdoor',
      customFields: sport.customFields || [],
      disciplines: sport.disciplines || [],
      equipmentRequirements: sport.equipmentRequirements || '',
      active: sport.active,
      displayOrder: sport.displayOrder,
    });
    setCreating(false);
  };

  const openCreate = () => {
    setEditing(null);
    setForm({ ...emptySport, displayOrder: sports.length + 1 });
    setCreating(true);
  };

  const closeForm = () => {
    setEditing(null);
    setCreating(false);
  };

  const handleSeedDefaults = async () => {
    setSeeding(true);
    try {
      const res = await initializeDefaultSports(user?.uid);
      toast.success(
        res.added + res.updated + res.deactivated > 0
          ? `Synced ${OFFICIAL_TOTAL_SPORTS_COUNT} official sports (${res.added} added, ${res.updated} updated, ${res.deactivated} deactivated)!`
          : `All ${OFFICIAL_TOTAL_SPORTS_COUNT} official sports are already up to date!`
      );
      await fetchSports();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to sync sports');
    } finally {
      setSeeding(false);
    }
  };

  const filteredSports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...sports]
      .sort((a, b) => a.displayOrder - b.displayOrder)
      .filter((s) => {
        const matchesFilter =
          categoryFilter === 'active'
            ? s.active
            : categoryFilter === 'inactive'
            ? !s.active
            : categoryFilter === 'outdoor'
            ? s.category !== 'indoor'
            : categoryFilter === 'indoor'
            ? s.category === 'indoor'
            : true;
        const matchesQuery =
          !q ||
          s.name.toLowerCase().includes(q) ||
          s.description.toLowerCase().includes(q);
        return matchesFilter && matchesQuery;
      });
  }, [sports, categoryFilter, searchQuery]);

  const addCustomField = () => {
    if (!newFieldLabel.trim()) {
      toast.error('Enter a field label');
      return;
    }
    const id = newFieldLabel
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .slice(0, 32);

    const field: CustomSportField = {
      id: id || `field_${Date.now()}`,
      label: newFieldLabel.trim(),
      type: newFieldType,
      required: newFieldRequired,
      ...(newFieldType === 'select'
        ? {
            options: newFieldOptions
              .split(',')
              .map((o) => o.trim())
              .filter(Boolean),
          }
        : {}),
    };

    setForm((f) => ({ ...f, customFields: [...(f.customFields || []), field] }));
    setNewFieldLabel('');
    setNewFieldOptions('');
  };

  const removeCustomField = (idx: number) => {
    setForm((f) => ({
      ...f,
      customFields: (f.customFields || []).filter((_, i) => i !== idx),
    }));
  };

  const addDiscipline = () => {
    const cleanName = newDiscName.trim();
    if (!cleanName) {
      toast.error('Enter a discipline name');
      return;
    }
    const id = cleanName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40);
    const current = form.disciplines || [];
    const nextItem: SportDiscipline = {
      id: id || `disc_${Date.now()}`,
      name: cleanName,
      participationType: newDiscType.trim() || 'Track',
      participationModel: newDiscModel,
      maxParticipants: newDiscModel === 'individual' ? 1 : Math.max(2, Math.min(100, newDiscMax || 2)),
      registrationOpen: true,
      ...(newDiscRequiredInfo.trim() ? { requiredInfo: newDiscRequiredInfo.trim() } : {}),
      displayOrder: current.length + 1,
    };
    setForm((f) => ({ ...f, disciplines: [...(f.disciplines || []), nextItem] }));
    setNewDiscName('');
    setNewDiscRequiredInfo('');
  };

  const toggleDisciplineOpen = (idx: number) => {
    setForm((f) => ({
      ...f,
      disciplines: (f.disciplines || []).map((d, i) =>
        i === idx ? { ...d, registrationOpen: !d.registrationOpen } : d
      ),
    }));
  };

  const removeDiscipline = (idx: number) => {
    setForm((f) => ({
      ...f,
      disciplines: (f.disciplines || []).filter((_, i) => i !== idx),
    }));
  };

  const handleSave = async () => {
    if (!form.name.trim()) {
      toast.error('Sport name is required');
      return;
    }
    if (form.teamCapacity < 1 || form.teamCapacity > 100) {
      toast.error('Team capacity must be between 1 and 100');
      return;
    }

    setSaving(true);
    try {
      const payload: Omit<SportData, 'id'> = {
        ...form,
        name: form.name.trim(),
        description: form.description.trim(),
        imageUrl: form.imageUrl.trim(),
        teamCapacity: form.participationModel === 'individual' ? 1 : Number(form.teamCapacity),
        equipmentRequirements: form.equipmentRequirements?.trim() || '',
      };

      if (editing) {
        await updateSport(editing.id, payload, user?.uid);
        toast.success(`Updated "${payload.name}"`);
      } else {
        await createSport(payload, user?.uid);
        toast.success(`Created "${payload.name}"`);
      }
      closeForm();
      await fetchSports();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to save sport');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string, name: string) => {
    if (!window.confirm(`Delete "${name}" permanently? Existing student/team references will retain its ID.`)) {
      return;
    }
    try {
      await deleteSport(id, user?.uid);
      toast.success('Sport deleted');
      await fetchSports();
    } catch {
      toast.error('Failed to delete sport');
    }
  };

  const handleToggleActive = async (sport: SportData) => {
    try {
      await updateSport(sport.id, { active: !sport.active }, user?.uid);
      toast.success(`${sport.name} ${sport.active ? 'disabled' : 'enabled'}`);
      await fetchSports();
    } catch {
      toast.error('Failed to update status');
    }
  };

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-forest uppercase">
              Sports Management
            </h1>
            <p className="text-charcoal-muted text-sm">
              Configure team capacities, imagery, participation models, and sport-specific fields ({sports.length} total)
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={handleSeedDefaults}
              disabled={seeding}
              className="btn-secondary text-sm py-2.5 px-4"
            >
              {seeding ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              Sync {OFFICIAL_TOTAL_SPORTS_COUNT} Official Sports
            </button>
            <button type="button" onClick={openCreate} className="btn-primary text-sm py-2.5 px-5">
              <Plus className="w-4 h-4" /> Add Sport
            </button>
          </div>
        </div>

        {/* Create / Edit Form */}
        <AnimatePresence>
          {(creating || editing) && (
            <motion.div
              initial={{ opacity: 0, y: -16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -16 }}
              className="card border-forest/35 shadow-lg"
            >
              <div className="flex items-center justify-between mb-5">
                <h2 className="text-forest font-display text-xl uppercase">
                  {creating ? 'Add New Sport' : `Edit Sport: ${editing?.name}`}
                </h2>
                <button type="button" onClick={closeForm} aria-label="Close form" className="p-1.5 text-charcoal-muted hover:text-forest">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="label">Sport Name *</label>
                  <input
                    value={form.name}
                    onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                    className="input-field"
                    placeholder="e.g. Cricket"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="label">Participation Model</label>
                    <select
                      value={form.participationModel}
                      onChange={(e) => {
                        const model = e.target.value as 'team' | 'individual';
                        setForm((f) => ({
                          ...f,
                          participationModel: model,
                          teamCapacity: model === 'individual' ? 1 : Math.max(2, f.teamCapacity),
                        }));
                      }}
                      className="input-field"
                    >
                      <option value="team">Team</option>
                      <option value="individual">Individual (1)</option>
                    </select>
                  </div>
                  <div>
                    <label className="label">Team Capacity *</label>
                    <input
                      type="number"
                      disabled={form.participationModel === 'individual'}
                      value={form.participationModel === 'individual' ? 1 : form.teamCapacity}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, teamCapacity: Math.max(1, parseInt(e.target.value) || 1) }))
                      }
                      className="input-field disabled:opacity-60"
                      min={1}
                      max={100}
                    />
                  </div>
                </div>

                <div className="md:col-span-2">
                  <label className="label">Description</label>
                  <textarea
                    value={form.description}
                    onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                    className="input-field resize-none"
                    rows={2}
                    placeholder="Short description displayed on discovery cards"
                  />
                </div>

                <div>
                  <label className="label">Sport Banner Image URL</label>
                  <input
                    value={form.imageUrl}
                    onChange={(e) => setForm((f) => ({ ...f, imageUrl: e.target.value }))}
                    className="input-field"
                    placeholder="https://..."
                  />
                </div>

                <div>
                  <label className="label">Equipment / Kit Requirements</label>
                  <input
                    value={form.equipmentRequirements || ''}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, equipmentRequirements: e.target.value }))
                    }
                    className="input-field"
                    placeholder="e.g. Running spikes / non-marking shoes required"
                  />
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-1">
                  <div>
                    <label className="label">Category</label>
                    <select
                      value={form.category || 'outdoor'}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, category: e.target.value as 'outdoor' | 'indoor' }))
                      }
                      className="input-field"
                    >
                      <option value="outdoor">Outdoor</option>
                      <option value="indoor">Indoor</option>
                    </select>
                  </div>
                  <div>
                    <label className="label">Display Order</label>
                    <input
                      type="number"
                      value={form.displayOrder}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, displayOrder: Math.max(0, parseInt(e.target.value) || 0) }))
                      }
                      className="input-field"
                      min={0}
                    />
                  </div>
                  <div className="flex items-center gap-3 pt-5">
                    <label className="text-charcoal-muted text-sm font-medium">Sport Active</label>
                    <button
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, active: !f.active }))}
                      aria-label="Toggle sport active"
                      className={`w-12 h-6 rounded-full transition-all ${
                        form.active ? 'bg-success' : 'bg-stone-dark'
                      }`}
                    >
                      <div
                        className={`w-5 h-5 bg-white rounded-full shadow transition-all mx-0.5 ${
                          form.active ? 'translate-x-6' : ''
                        }`}
                      />
                    </button>
                  </div>
                </div>
              </div>

              {/* Sport-Specific Custom Fields Builder */}
              <div className="mt-6 pt-5 border-t border-stone">
                <div className="flex items-center gap-2 text-forest font-semibold text-sm mb-3">
                  <Settings2 className="w-4 h-4 text-forest" />
                  Sport-Specific Registration Fields (e.g. Shoe Size, Skate Size, Glove Size)
                </div>

                {form.customFields && form.customFields.length > 0 && (
                  <div className="space-y-2 mb-4">
                    {form.customFields.map((cf, idx) => (
                      <div
                        key={`${cf.id}-${idx}`}
                        className="flex items-center justify-between p-2.5 rounded-lg bg-cream border border-stone text-xs"
                      >
                        <div>
                          <span className="text-charcoal font-semibold">{cf.label}</span>{' '}
                          <span className="text-charcoal-muted">
                            ({cf.type}
                            {cf.required ? ', required' : ', optional'}
                            {cf.options?.length ? ` · Options: ${cf.options.join(', ')}` : ''})
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeCustomField(idx)}
                          aria-label={`Remove ${cf.label}`}
                          className="text-terracotta hover:text-terracotta-dark p-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end bg-cream p-3 rounded-xl border border-stone">
                  <div className="sm:col-span-4">
                    <label className="label text-[10px]">Field Label</label>
                    <input
                      value={newFieldLabel}
                      onChange={(e) => setNewFieldLabel(e.target.value)}
                      className="input-field py-2 text-xs"
                      placeholder="e.g. Shoe Size"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="label text-[10px]">Type</label>
                    <select
                      value={newFieldType}
                      onChange={(e) => setNewFieldType(e.target.value as 'text' | 'select' | 'number')}
                      className="input-field py-2 text-xs"
                    >
                      <option value="text">Text</option>
                      <option value="select">Dropdown</option>
                      <option value="number">Number</option>
                    </select>
                  </div>
                  <div className="sm:col-span-4">
                    <label className="label text-[10px]">
                      {newFieldType === 'select' ? 'Comma Options' : 'Required?'}
                    </label>
                    {newFieldType === 'select' ? (
                      <input
                        value={newFieldOptions}
                        onChange={(e) => setNewFieldOptions(e.target.value)}
                        className="input-field py-2 text-xs"
                        placeholder="UK 6, UK 7, UK 8..."
                      />
                    ) : (
                      <label className="flex items-center gap-2 text-xs text-charcoal-muted py-2">
                        <input
                          type="checkbox"
                          checked={newFieldRequired}
                          onChange={(e) => setNewFieldRequired(e.target.checked)}
                        />
                        Required field
                      </label>
                    )}
                  </div>
                  <div className="sm:col-span-2">
                    <button
                      type="button"
                      onClick={addCustomField}
                      className="btn-secondary w-full py-2 text-xs"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add Field
                    </button>
                  </div>
                </div>
              </div>

              {/* Configurable Event Disciplines Builder (e.g. Athletics Track & Field events) */}
              <div className="mt-6 pt-5 border-t border-stone">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2 text-forest font-semibold text-sm">
                    <Sparkles className="w-4 h-4 text-gold-ink" />
                    Configurable Event Disciplines ({form.disciplines?.length || 0})
                  </div>
                  <span className="text-[11px] text-charcoal-muted">
                    Admin-configured only · Optional per sport
                  </span>
                </div>

                {form.disciplines && form.disciplines.length > 0 && (
                  <div className="space-y-2 mb-4">
                    {form.disciplines.map((disc, idx) => (
                      <div
                        key={`${disc.id}-${idx}`}
                        className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-cream border border-stone text-xs"
                      >
                        <div className="min-w-0">
                          <span className="text-charcoal font-semibold">
                            #{disc.displayOrder} {disc.name}
                          </span>{' '}
                          <span className="text-charcoal-muted">
                            ({disc.participationType} ·{' '}
                            {disc.participationModel === 'individual'
                              ? 'Individual (1)'
                              : `Team (max ${disc.maxParticipants})`}
                            {disc.requiredInfo ? ` · Req: ${disc.requiredInfo}` : ''})
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => toggleDisciplineOpen(idx)}
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                              disc.registrationOpen
                                ? 'bg-success/15 text-success border border-success/30'
                                : 'bg-stone/60 text-charcoal-muted'
                            }`}
                          >
                            {disc.registrationOpen ? 'Open' : 'Paused'}
                          </button>
                          <button
                            type="button"
                            onClick={() => removeDiscipline(idx)}
                            aria-label={`Remove ${disc.name}`}
                            className="text-terracotta hover:text-terracotta-dark p-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end bg-cream p-3 rounded-xl border border-stone">
                  <div className="sm:col-span-3">
                    <label className="label text-[10px]">Discipline Name</label>
                    <input
                      value={newDiscName}
                      onChange={(e) => setNewDiscName(e.target.value)}
                      className="input-field py-2 text-xs"
                      placeholder="e.g. Track Event"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="label text-[10px]">Type</label>
                    <input
                      value={newDiscType}
                      onChange={(e) => setNewDiscType(e.target.value)}
                      className="input-field py-2 text-xs"
                      placeholder="Track / Field / Relay"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="label text-[10px]">Participation</label>
                    <select
                      value={newDiscModel}
                      onChange={(e) => {
                        const model = e.target.value as 'individual' | 'team';
                        setNewDiscModel(model);
                        if (model === 'individual') setNewDiscMax(1);
                        else setNewDiscMax((m) => Math.max(2, m));
                      }}
                      className="input-field py-2 text-xs"
                    >
                      <option value="individual">Individual</option>
                      <option value="team">Team</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="label text-[10px]">Max Players</label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      disabled={newDiscModel === 'individual'}
                      value={newDiscModel === 'individual' ? 1 : newDiscMax}
                      onChange={(e) =>
                        setNewDiscMax(Math.max(1, parseInt(e.target.value, 10) || 1))
                      }
                      className="input-field py-2 text-xs disabled:opacity-60"
                    />
                  </div>
                  <div className="sm:col-span-3 flex gap-2 items-end">
                    <div className="flex-1">
                      <label className="label text-[10px]">Required Info</label>
                      <input
                        value={newDiscRequiredInfo}
                        onChange={(e) => setNewDiscRequiredInfo(e.target.value)}
                        className="input-field py-2 text-xs"
                        placeholder="Optional note"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={addDiscipline}
                      className="btn-secondary py-2 px-3 text-xs whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex gap-3 mt-6 pt-4 border-t border-stone">
                <button type="button" onClick={handleSave} disabled={saving} className="btn-primary text-sm">
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                  {saving ? 'Saving...' : 'Save Sport'}
                </button>
                <button type="button" onClick={closeForm} className="btn-secondary text-sm">
                  Cancel
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Structured Search & Category Filter Toolbar */}
        <div className="card p-3 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            {(
              [
                { id: 'all', label: `All (${sports.length})` },
                { id: 'outdoor', label: `Outdoor (${sports.filter((s) => s.category !== 'indoor').length})` },
                { id: 'indoor', label: `Indoor (${sports.filter((s) => s.category === 'indoor').length})` },
                { id: 'active', label: `Active (${sports.filter((s) => s.active).length})` },
                { id: 'inactive', label: `Inactive (${sports.filter((s) => !s.active).length})` },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setCategoryFilter(f.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
                  categoryFilter === f.id
                    ? 'bg-forest text-white shadow-sm'
                    : 'bg-cream border border-stone text-charcoal-muted hover:text-forest'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <StructuredSearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Search sport by name..."
            ariaLabel="Search sports"
            className="w-full lg:w-72"
          />
        </div>

        {/* Sports Grid (2 per row on mobile/small screens, 4 per row on large screens) */}
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="w-8 h-8 animate-spin text-forest" />
          </div>
        ) : filteredSports.length === 0 ? (
          <div className="card text-center py-12 text-charcoal-muted text-sm">
            No sports match your current filter.
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4 lg:gap-5">
            {filteredSports.map((sport, i) => {
              const counts = sportCounts.get(sport.id) || { registrations: 0, teams: 0 };
              return (
              <div key={sport.id} className="rounded-2xl min-w-0">
                <motion.div
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.025 }}
                  className={`card-hover h-full p-0 overflow-hidden flex flex-col justify-between ${
                    !sport.active ? 'opacity-65' : ''
                  }`}
                >
                <div>
                  <div className="relative h-24 sm:h-32 bg-forest-deep">
                    <img
                      src={getSportImage(sport, 480)}
                      alt={sport.name}
                      onError={(e) => {
                        e.currentTarget.onerror = null;
                        e.currentTarget.src = getSportFallbackImage(sport, 480);
                      }}
                      className="w-full h-full object-cover object-center"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-forest-deep via-forest-deep/25 to-transparent" />
                    <div className="absolute top-2 left-2 right-2 flex flex-wrap items-center gap-1">
                      <span className="px-1.5 py-0.5 rounded bg-forest/90 border border-gold/40 text-[10px] text-cream font-mono">
                        #{sport.displayOrder}
                      </span>
                      <span className="hidden sm:inline-block px-1.5 py-0.5 rounded bg-forest-deep/85 border border-white/20 text-[9px] text-cream uppercase tracking-wider font-semibold">
                        {getSportCategoryLabel(sport.category).replace(' Sports', '')}
                      </span>
                      <span className={`px-2 py-0.5 rounded-full text-[9px] sm:text-[10px] font-semibold uppercase tracking-wider ${sport.active ? 'bg-cream text-forest border border-gold/50' : 'bg-terracotta text-white'}`}>
                        {sport.active ? 'Active' : 'Off'}
                      </span>
                    </div>
                  </div>
                  <div className="p-2.5 sm:p-4">
                    <div className="flex items-center justify-between gap-1.5 mb-1">
                      <h3 className="font-display text-sm sm:text-lg font-bold text-forest uppercase truncate">{sport.name}</h3>
                      <span className="text-[11px] font-semibold text-gold-ink flex items-center gap-1 flex-shrink-0">
                        <Users className="w-3 h-3 text-forest" /> {sport.teamCapacity}
                      </span>
                    </div>
                    <p className="text-charcoal-muted text-[11px] sm:text-xs line-clamp-2 mb-2.5">{sport.description}</p>
                    <div className="grid grid-cols-2 gap-1.5 text-[10px] sm:text-xs mb-2">
                      <div className="px-2 py-1 rounded-lg bg-cream border border-stone truncate">
                        <span className="text-charcoal-muted">Reg:</span>{' '}
                        <strong className="text-forest tabular-nums">{counts.registrations}</strong>
                      </div>
                      <div className="px-2 py-1 rounded-lg bg-cream border border-stone truncate">
                        <span className="text-charcoal-muted">Teams:</span>{' '}
                        <strong className="text-forest tabular-nums">{counts.teams}</strong>
                      </div>
                    </div>
                    {sport.customFields && sport.customFields.length > 0 && (
                      <div className="hidden sm:flex flex-wrap gap-1">
                        {sport.customFields.map((cf) => (
                          <span key={cf.id} className="badge badge-forest text-[10px]">
                            {cf.label}
                          </span>
                        ))}
                      </div>
                    )}
                    {sport.disciplines && sport.disciplines.length > 0 && (
                      <div className="mt-1 hidden sm:flex flex-wrap gap-1">
                        <span className="badge badge-gold text-[10px]">
                          {sport.disciplines.length} {sport.disciplines.length === 1 ? 'Discipline' : 'Disciplines'}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 px-2.5 sm:px-4 pb-3 pt-2 border-t border-stone">
                  <button
                    type="button"
                    onClick={() => openEdit(sport)}
                    className="btn-secondary text-[11px] sm:text-xs py-1.5 px-2 sm:px-3 min-h-[32px] flex-1"
                  >
                    <Edit2 className="w-3 h-3 sm:w-3.5 sm:h-3.5" /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleActive(sport)}
                    className="btn-secondary text-[11px] sm:text-xs py-1.5 px-2 sm:px-3 min-h-[32px] flex-1"
                  >
                    {sport.active ? 'Disable' : 'Enable'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(sport.id, sport.name)}
                    aria-label={`Delete ${sport.name}`}
                    className="p-1.5 sm:p-2 text-terracotta hover:bg-terracotta/12 rounded-lg transition-colors flex-shrink-0"
                    title="Delete sport"
                  >
                    <Trash2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  </button>
                </div>
              </motion.div>
              </div>
              );
            })}
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
