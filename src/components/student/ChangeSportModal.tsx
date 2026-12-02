import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Dumbbell, Loader2, Users, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { changeStudentSport } from '../../lib/firestore';
import type { SportData, StudentProfile } from '../../store/appStore';
import {
  getPublicActiveSports,
  getSportFallbackImage,
  getSportImage,
  groupSportsByCategory,
} from '../../utils/helpers';

interface ChangeSportModalProps {
  open: boolean;
  onClose: () => void;
  student: StudentProfile;
  sports: SportData[];
  initialSportId?: string;
}

function ChangeSportModalForm({
  onClose,
  student,
  sports,
  initialSportId,
}: Omit<ChangeSportModalProps, 'open'>) {
  const activeSports = getPublicActiveSports(sports);
  const groupedSports = groupSportsByCategory(activeSports);
  const resolvedInitial = initialSportId || student.selectedSport;
  const [selectedId, setSelectedId] = useState(resolvedInitial);
  const [extraFields, setExtraFields] = useState<Record<string, string>>(
    resolvedInitial === student.selectedSport ? student.extraFields || {} : {}
  );
  const [extraErrors, setExtraErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const selectedSport = activeSports.find((s) => s.id === selectedId) || null;
  const openDisciplines = (selectedSport?.disciplines || [])
    .filter((d) => d.registrationOpen)
    .sort((a, b) => a.displayOrder - b.displayOrder);
  const selectedDiscipline =
    openDisciplines.find((d) => d.name === extraFields.discipline || d.id === extraFields.discipline) ||
    null;

  const handleSelectSport = (sport: SportData) => {
    setSelectedId(sport.id);
    if (sport.id !== student.selectedSport) {
      setExtraFields({});
    } else {
      setExtraFields(student.extraFields || {});
    }
    setExtraErrors({});
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId) {
      toast.error('Please select a sport');
      return;
    }

    const errs: Record<string, string> = {};
    if (openDisciplines.length > 0 && !extraFields.discipline?.trim()) {
      errs.discipline = 'Please choose an event discipline';
    }
    if (selectedSport?.customFields?.length) {
      for (const f of selectedSport.customFields) {
        if (f.required && !extraFields[f.id]?.trim()) {
          errs[f.id] = `${f.label} is required`;
        }
      }
    }
    if (Object.keys(errs).length > 0) {
      setExtraErrors(errs);
      return;
    }

    setSaving(true);
    try {
      const filteredExtra: Record<string, string> = {};
      if (openDisciplines.length > 0 && extraFields.discipline?.trim()) {
        filteredExtra.discipline = extraFields.discipline.trim();
      }
      if (selectedSport?.customFields?.length) {
        for (const f of selectedSport.customFields) {
          const val = extraFields[f.id]?.trim();
          if (val) filteredExtra[f.id] = val;
        }
      }
      await changeStudentSport(student.uid, selectedId, filteredExtra);
      toast.success(`Priority sport updated to ${selectedSport?.name || selectedId}!`);
      onClose();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Unable to change sport');
    } finally {
      setSaving(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 bg-charcoal/70 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label="Change Priority Sport"
        initial={{ scale: 0.95, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.95, opacity: 0 }}
        className="card max-w-2xl w-full border-stone shadow-2xl"
      >
            <div className="flex items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="font-display text-2xl font-bold text-forest uppercase flex items-center gap-2">
                  <Dumbbell className="w-5 h-5 text-forest" /> Change Priority Sport
                </h2>
                <p className="text-charcoal-muted text-xs mt-0.5">
                  Switch to any active sport before creating or joining a squad.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-2 text-charcoal-muted hover:text-forest rounded-lg hover:bg-stone/50 transition-colors"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div className="space-y-4">
                {(
                  [
                    { label: 'Outdoor Sports', list: groupedSports.outdoor },
                    { label: 'Indoor Sports', list: groupedSports.indoor },
                  ] as const
                )
                  .filter((grp) => grp.list.length > 0)
                  .map((grp) => (
                    <div key={grp.label}>
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-forest">
                          {grp.label}
                        </span>
                        <span className="text-[10px] text-charcoal-muted font-medium">
                          {grp.list.length} active
                        </span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {grp.list.map((sport) => {
                          const isActive = selectedId === sport.id;
                          return (
                            <button
                              key={sport.id}
                              type="button"
                              onClick={() => handleSelectSport(sport)}
                              className={`text-left relative rounded-xl overflow-hidden border-2 transition-all aspect-[16/10] bg-forest-deep ${
                                isActive
                                  ? 'border-forest shadow-md ring-2 ring-gold/60'
                                  : 'border-stone hover:border-forest/50'
                              }`}
                            >
                              <img
                                src={getSportImage(sport, 360)}
                                alt={sport.name}
                                loading="lazy"
                                onError={(e) => {
                                  e.currentTarget.onerror = null;
                                  e.currentTarget.src = getSportFallbackImage(sport, 360);
                                }}
                                className="w-full h-full object-cover object-center"
                              />
                              <div className="absolute inset-0 bg-gradient-to-t from-forest-deep/90 via-forest-deep/25 to-transparent" />
                              <div className="absolute bottom-2 left-2.5 right-2.5">
                                <div className="text-white text-xs font-bold leading-tight truncate">
                                  {sport.name}
                                </div>
                                <div className="text-gold text-[11px] font-medium flex items-center gap-1">
                                  <Users className="w-3 h-3" />
                                  {sport.teamCapacity === 1
                                    ? 'Solo (1 Player)'
                                    : `Team of ${sport.teamCapacity}`}
                                </div>
                              </div>
                              {isActive && (
                                <div className="absolute top-2 right-2 w-5 h-5 bg-forest border border-gold rounded-full flex items-center justify-center">
                                  <Check className="w-3.5 h-3.5 text-white" />
                                </div>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
              </div>

              {selectedSport && (
                <div className="p-3 rounded-xl bg-cream border border-stone text-xs text-charcoal-muted space-y-1">
                  <div>
                    <span className="text-forest font-semibold">Participation Mode: </span>
                    {selectedSport.participationModel === 'individual' || selectedSport.teamCapacity === 1
                      ? 'Individual Participation (no multi-player team required)'
                      : `Team Event (Squad of ${selectedSport.teamCapacity} players)`}
                  </div>
                  {selectedSport.equipmentRequirements && (
                    <div>
                      <span className="text-gold-ink font-semibold">Equipment Note: </span>
                      {selectedSport.equipmentRequirements}
                    </div>
                  )}
                </div>
              )}

              {openDisciplines.length > 0 && (
                <div className="space-y-2 border-t border-stone pt-3">
                  <div className="text-xs font-semibold uppercase tracking-wider text-forest">
                    {selectedSport?.name} — Event Discipline *
                  </div>
                  <select
                    className="input-field py-2 text-sm"
                    value={extraFields.discipline || ''}
                    onChange={(e) => {
                      setExtraFields((prev) => ({ ...prev, discipline: e.target.value }));
                      setExtraErrors((prev) => ({ ...prev, discipline: '' }));
                    }}
                  >
                    <option value="">Select Discipline</option>
                    {openDisciplines.map((d) => (
                      <option key={d.id} value={d.name}>
                        {d.name} ({d.participationType} ·{' '}
                        {d.participationModel === 'individual'
                          ? 'Individual'
                          : `Team max ${d.maxParticipants}`}
                        )
                      </option>
                    ))}
                  </select>
                  {selectedDiscipline?.requiredInfo && (
                    <p className="text-[11px] text-charcoal-muted">
                      Required Info: {selectedDiscipline.requiredInfo}
                    </p>
                  )}
                  {extraErrors.discipline && (
                    <p className="text-terracotta text-xs">{extraErrors.discipline}</p>
                  )}
                </div>
              )}

              {selectedSport?.customFields && selectedSport.customFields.length > 0 && (
                <div className="space-y-3 border-t border-stone pt-3">
                  <div className="text-xs font-semibold uppercase tracking-wider text-forest">
                    {selectedSport.name} — Required Specifications
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {selectedSport.customFields.map((field) => (
                      <div key={field.id}>
                        <label className="label">
                          {field.label} {field.required && '*'}
                        </label>
                        {field.type === 'select' && field.options?.length ? (
                          <select
                            className="input-field py-2 text-sm"
                            value={extraFields[field.id] || ''}
                            onChange={(e) => {
                              setExtraFields((prev) => ({ ...prev, [field.id]: e.target.value }));
                              setExtraErrors((prev) => ({ ...prev, [field.id]: '' }));
                            }}
                          >
                            <option value="">Select {field.label}</option>
                            {field.options.map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <input
                            type={field.type === 'number' ? 'number' : 'text'}
                            className="input-field py-2 text-sm"
                            placeholder={field.placeholder || field.label}
                            value={extraFields[field.id] || ''}
                            onChange={(e) => {
                              setExtraFields((prev) => ({ ...prev, [field.id]: e.target.value }));
                              setExtraErrors((prev) => ({ ...prev, [field.id]: '' }));
                            }}
                          />
                        )}
                        {extraErrors[field.id] && (
                          <p className="text-terracotta-dark text-xs mt-1">{extraErrors[field.id]}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex gap-3 pt-2 border-t border-stone">
                <button
                  type="button"
                  onClick={onClose}
                  className="btn-secondary flex-1 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="btn-primary flex-1 text-sm"
                >
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                  {saving ? 'Updating...' : 'Save Sport'}
                </button>
              </div>
            </form>
      </motion.div>
    </motion.div>
  );
}

export default function ChangeSportModal({
  open,
  onClose,
  student,
  sports,
  initialSportId,
}: ChangeSportModalProps) {
  return (
    <AnimatePresence>
      {open && (
        <ChangeSportModalForm
          key={`${student.uid}-${student.selectedSport}-${initialSportId || 'current'}`}
          onClose={onClose}
          student={student}
          sports={sports}
          initialSportId={initialSportId}
        />
      )}
    </AnimatePresence>
  );
}
