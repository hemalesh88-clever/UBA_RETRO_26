import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  getAllSportsAdmin,
  getAllSports,
  createSport,
  updateSport,
  deleteSport,
  initializeDefaultSports,
} from '../../lib/firestore';
import { useAppStore, type CustomSportField, type SportData } from '../../store/appStore';
import AdminLayout from '../../components/layout/AdminLayout';
import Tilt3DCard from '../../components/ui/Tilt3DCard';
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
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'active' | 'outdoor' | 'indoor' | 'solo'>('all');

  // New custom field draft
  const [newFieldLabel, setNewFieldLabel] = useState('');
  const [newFieldType, setNewFieldType] = useState<'text' | 'select' | 'number'>('text');
  const [newFieldRequired, setNewFieldRequired] = useState(true);
  const [newFieldOptions, setNewFieldOptions] = useState('');

  const fetchSports = async (showSpinner = true) => {
    if (showSpinner) setLoading(true);
    try {
      const [allAdmin, activePublic] = await Promise.all([
        getAllSportsAdmin(),
        getAllSports(),
      ]);
      setSports(allAdmin);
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
    Promise.all([getAllSportsAdmin(), getAllSports()])
      .then(([allAdmin, activePublic]) => {
        if (!active) return;
        setSports(allAdmin);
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
      const res = await initializeDefaultSports();
      toast.success(
        res.added + res.updated > 0
          ? `Synced sports (${res.added} added, ${res.updated} updated)!`
          : 'All 17 default sports are already up to date!'
      );
      await fetchSports();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to sync sports');
    } finally {
      setSeeding(false);
    }
  };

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
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white uppercase">
              Sports Management
            </h1>
            <p className="text-gray-cool text-sm">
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
              Sync 17 Default Sports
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
              className="card border-orange/40"
            >
              <div className="flex items-center justify-between mb-5">
                <h2 className="text-white font-display text-xl uppercase">
                  {creating ? 'Add New Sport' : `Edit Sport: ${editing?.name}`}
                </h2>
                <button type="button" onClick={closeForm} className="p-1.5 text-gray-cool hover:text-white">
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
                    <label className="text-gray-cool text-sm font-medium">Sport Active</label>
                    <button
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, active: !f.active }))}
                      className={`w-12 h-6 rounded-full transition-all ${
                        form.active ? 'bg-emerald' : 'bg-white/20'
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
              <div className="mt-6 pt-5 border-t border-white/10">
                <div className="flex items-center gap-2 text-white font-semibold text-sm mb-3">
                  <Settings2 className="w-4 h-4 text-orange" />
                  Sport-Specific Registration Fields (e.g. Shoe Size, Skate Size, Glove Size)
                </div>

                {form.customFields && form.customFields.length > 0 && (
                  <div className="space-y-2 mb-4">
                    {form.customFields.map((cf, idx) => (
                      <div
                        key={`${cf.id}-${idx}`}
                        className="flex items-center justify-between p-2.5 rounded-lg bg-navy/70 border border-white/10 text-xs"
                      >
                        <div>
                          <span className="text-white font-semibold">{cf.label}</span>{' '}
                          <span className="text-gray-cool">
                            ({cf.type}
                            {cf.required ? ', required' : ', optional'}
                            {cf.options?.length ? ` · Options: ${cf.options.join(', ')}` : ''})
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeCustomField(idx)}
                          className="text-red-400 hover:text-red-300 p-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end bg-navy/50 p-3 rounded-xl border border-white/10">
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
                      <label className="flex items-center gap-2 text-xs text-gray-cool py-2">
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

              <div className="flex gap-3 mt-6 pt-4 border-t border-white/10">
                <button type="button" onClick={handleSave} disabled={saving} className="btn-primary text-sm">
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                  {saving ? 'Saving...' : 'Save Sport'}
                </button>
                <button type="button" onClick={closeForm} className="btn-ghost text-sm">
                  Cancel
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Interactive Category Filter Row */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {(
            [
              { id: 'all', label: `All Sports (${sports.length})` },
              { id: 'active', label: `Active (${sports.filter((s) => s.active).length})` },
              { id: 'outdoor', label: `Outdoor (${sports.filter((s) => s.category !== 'indoor').length})` },
              { id: 'indoor', label: `Indoor (${sports.filter((s) => s.category === 'indoor').length})` },
              { id: 'solo', label: `Solo (${sports.filter((s) => s.teamCapacity === 1).length})` },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setCategoryFilter(f.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
                categoryFilter === f.id
                  ? 'bg-orange text-white shadow-md shadow-orange/20'
                  : 'bg-midnight border border-white/10 text-gray-cool hover:text-white'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {/* Sports Grid */}
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="w-8 h-8 animate-spin text-orange" />
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {sports
              .filter((s) => {
                if (categoryFilter === 'active') return s.active;
                if (categoryFilter === 'outdoor') return s.category !== 'indoor';
                if (categoryFilter === 'indoor') return s.category === 'indoor';
                if (categoryFilter === 'solo') return s.teamCapacity === 1;
                return true;
              })
              .map((sport, i) => (
              <Tilt3DCard key={sport.id} maxTilt={5.5} className="rounded-xl">
                <motion.div
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.025 }}
                  className={`card-hover h-full p-0 overflow-hidden flex flex-col justify-between ${
                    !sport.active ? 'opacity-60' : ''
                  }`}
                >
                <div>
                  <div className="relative h-36 bg-navy">
                    {sport.imageUrl && (
                      <img src={sport.imageUrl} alt={sport.name} className="w-full h-full object-cover" />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-midnight via-midnight/25 to-transparent" />
                    <div className="absolute top-3 left-3 flex gap-2">
                      <span className="px-2 py-0.5 rounded bg-navy/85 border border-white/15 text-[11px] text-gray-cool font-mono">
                        #{sport.displayOrder}
                      </span>
                      <span className={`badge ${sport.active ? 'badge-green' : 'badge-red'}`}>
                        {sport.active ? 'Active' : 'Disabled'}
                      </span>
                    </div>
                  </div>
                  <div className="p-5">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <h3 className="font-display text-xl font-bold text-white uppercase">{sport.name}</h3>
                      <span className="text-xs font-semibold text-amber flex items-center gap-1">
                        <Users className="w-3.5 h-3.5 text-orange" /> {sport.teamCapacity}
                      </span>
                    </div>
                    <p className="text-gray-cool text-xs line-clamp-2 mb-3">{sport.description}</p>
                    {sport.customFields && sport.customFields.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {sport.customFields.map((cf) => (
                          <span key={cf.id} className="badge badge-orange text-[10px]">
                            {cf.label}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex gap-2 px-5 pb-5 pt-3 border-t border-white/10">
                  <button
                    type="button"
                    onClick={() => openEdit(sport)}
                    className="btn-ghost text-xs py-2 px-3 flex-1 border border-white/15"
                  >
                    <Edit2 className="w-3.5 h-3.5" /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleActive(sport)}
                    className="btn-ghost text-xs py-2 px-3 flex-1 border border-white/15"
                  >
                    {sport.active ? 'Disable' : 'Enable'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(sport.id, sport.name)}
                    className="p-2 text-red-400 hover:bg-red-500/15 rounded-lg transition-all"
                    title="Delete sport"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </motion.div>
              </Tilt3DCard>
            ))}
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
