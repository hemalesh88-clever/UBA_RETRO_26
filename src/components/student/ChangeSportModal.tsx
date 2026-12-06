import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  Barbell as Dumbbell,
  SpinnerGap as Loader2,
  Lock,
  UserCheck,
  UsersThree as Users,
  X,
} from '@phosphor-icons/react';
import toast from 'react-hot-toast';
import { changeStudentSport } from '../../lib/firestore';
import { getOfficialSportAllocationSpec } from '../../data/officialSports';
import { useAppStore, type SportData, type StudentProfile } from '../../store/appStore';
import SportIcon from '../ui/SportIcon';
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
  const { setStudentProfile } = useAppStore();
  const isQrLocked = Boolean(student.studentQrCredentialId);
  const activeSports = getPublicActiveSports(sports);
  const groupedSports = groupSportsByCategory(activeSports);
  const resolvedInitial = initialSportId || student.selectedSport;
  const [selectedId, setSelectedId] = useState(resolvedInitial);
  const [extraFields, setExtraFields] = useState<Record<string, string>>(
    resolvedInitial === student.selectedSport ? student.extraFields || {} : {}
  );
  const [extraErrors, setExtraErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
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
    setFormError(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (isQrLocked) {
      setFormError('Your Priority Sport is locked because your Virtual QR E-Pass has already been issued.');
      return;
    }
    if (!selectedId) {
      setFormError('Please select a sport');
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
      setStudentProfile({
        ...student,
        selectedSport: selectedId,
        extraFields: filteredExtra,
      });
      toast.success(`Priority sport updated to ${selectedSport?.name || selectedId}!`);
      onClose();
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Unable to change sport');
    } finally {
      setSaving(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 pt-[env(safe-area-inset-top,0px)] sm:p-4 overflow-hidden"
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label="Choose or Change Priority Sport"
        initial={{ y: 24, scale: 0.98, opacity: 0 }}
        animate={{ y: 0, scale: 1, opacity: 1 }}
        exit={{ y: 24, scale: 0.98, opacity: 0 }}
        transition={{ duration: 0.18, ease: 'easeOut' }}
        onClick={(e) => e.stopPropagation()}
        className="bg-cream-surface border border-stone w-full sm:max-w-2xl rounded-t-3xl sm:rounded-2xl shadow-theme-lg flex flex-col max-h-[90vh] max-h-[90dvh] sm:max-h-[86vh] sm:max-h-[86dvh] overflow-hidden"
      >
        {/* Pinned Header */}
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-stone flex items-center justify-between gap-3 flex-shrink-0 bg-cream-surface">
          <div className="min-w-0">
            <h2 className="font-display text-xl sm:text-2xl font-bold text-forest uppercase flex items-center gap-2 truncate">
              <Dumbbell className="w-5 h-5 text-forest flex-shrink-0" />
              <span className="truncate">{student.selectedSport ? 'Change Priority Sport' : 'Choose Priority Sport'}</span>
            </h2>
            <p className="text-charcoal-muted text-xs mt-0.5 truncate">
              Tap a sport below and confirm with Save Sport.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-charcoal-muted hover:text-forest rounded-xl hover:bg-stone/50 active:scale-[0.95] transition-all flex-shrink-0"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="flex flex-col flex-1 min-h-0">
          {/* Scrollable Body */}
          <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-3.5 sm:py-4 space-y-4">
            {isQrLocked && (
              <div className="p-3 rounded-xl bg-gold/15 border border-gold/45 text-gold-ink text-xs font-medium flex items-center gap-2">
                <Lock className="w-4 h-4 flex-shrink-0" />
                <span>Your Priority Sport is locked because your Virtual QR E-Pass has already been generated.</span>
              </div>
            )}

            {formError && (
              <div role="alert" className="p-2.5 rounded-xl bg-terracotta/12 border border-terracotta/40 text-terracotta-dark text-xs font-medium">
                {formError}
              </div>
            )}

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
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 sm:gap-2.5">
                      {grp.list.map((sport) => {
                        const isActive = selectedId === sport.id;
                        return (
                          <button
                            key={sport.id}
                            type="button"
                            disabled={isQrLocked}
                            onClick={() => handleSelectSport(sport)}
                            className={`text-left relative rounded-xl overflow-hidden border-2 transition-all active:scale-[0.97] aspect-[16/10] bg-shell-deep disabled:opacity-60 ${
                              isActive
                                ? 'border-brand shadow-theme-accent ring-2 ring-brand/40'
                                : 'border-stone hover:border-brand/55'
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
                            <div className="absolute inset-0 bg-gradient-to-t from-[#0B0F14]/90 via-[#0B0F14]/25 to-transparent" />
                            <div className="absolute bottom-2 left-2.5 right-2.5">
                              <div className="text-white text-xs font-bold leading-tight truncate flex items-center gap-1.5">
                                <SportIcon sportId={sport.id} className="w-3.5 h-3.5 text-brand-light flex-shrink-0" />
                                <span className="truncate">{sport.name}</span>
                              </div>
                              <div className="text-brand-light text-[11px] font-medium flex items-center gap-1 mt-0.5">
                                {sport.participationModel === 'team' ? (
                                  <>
                                    <Users className="w-3 h-3" />
                                    Team · {sport.teamCapacity} Players
                                  </>
                                ) : (
                                  <>
                                    <UserCheck className="w-3 h-3" />
                                    Individual Track
                                  </>
                                )}
                              </div>
                            </div>
                            {isActive && (
                              <div className="absolute top-2 right-2 w-5 h-5 bg-brand border border-white rounded-full flex items-center justify-center shadow-theme-accent">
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
                  {selectedSport.participationModel === 'team'
                    ? `Team Sport (${selectedSport.teamCapacity} Qualifying Players)`
                    : 'Individual Track Participation'}
                </div>
                {(getOfficialSportAllocationSpec(selectedSport.id)?.summary ||
                  selectedSport.equipmentRequirements) && (
                  <div>
                    <span className="text-gold-ink font-semibold">Equipment Allocation: </span>
                    {getOfficialSportAllocationSpec(selectedSport.id)?.summary ||
                      selectedSport.equipmentRequirements}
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
                      {d.name} ({d.participationType} · Individual)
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
          </div>

          {/* Sticky Bottom Footer (Always Visible on Mobile & Desktop) */}
          <div className="px-4 sm:px-6 py-3 sm:py-3.5 border-t border-stone bg-cream-surface flex items-center justify-between gap-2.5 flex-shrink-0 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
            <div className="hidden sm:block min-w-0 text-xs text-charcoal-muted truncate">
              Selected:{' '}
              <strong className="text-forest">{selectedSport?.name || 'None'}</strong>
            </div>
            <div className="flex items-center gap-2.5 w-full sm:w-auto sm:ml-auto">
              <button
                type="button"
                onClick={onClose}
                className="btn-secondary flex-1 sm:flex-initial text-sm py-2.5 px-4"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || isQrLocked || !selectedId}
                className="btn-primary flex-1 sm:flex-initial text-sm py-2.5 px-5"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                {saving ? 'Saving...' : selectedSport ? `Save ${selectedSport.name}` : 'Save Sport'}
              </button>
            </div>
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
  const modalNode = (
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

  if (typeof document !== 'undefined') {
    return createPortal(modalNode, document.body);
  }
  return modalNode;
}
