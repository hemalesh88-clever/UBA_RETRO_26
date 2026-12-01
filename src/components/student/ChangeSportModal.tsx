import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Dumbbell, Loader2, Users, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { changeStudentSport } from '../../lib/firestore';
import type { SportData, StudentProfile } from '../../store/appStore';
import { optimizeImageUrl } from '../../utils/helpers';

interface ChangeSportModalProps {
  open: boolean;
  onClose: () => void;
  student: StudentProfile;
  sports: SportData[];
}

function ChangeSportModalForm({
  onClose,
  student,
  sports,
}: Omit<ChangeSportModalProps, 'open'>) {
  const [selectedId, setSelectedId] = useState(student.selectedSport);
  const [extraFields, setExtraFields] = useState<Record<string, string>>(student.extraFields || {});
  const [extraErrors, setExtraErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const selectedSport = sports.find((s) => s.id === selectedId) || null;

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

    if (selectedSport?.customFields?.length) {
      const errs: Record<string, string> = {};
      for (const f of selectedSport.customFields) {
        if (f.required && !extraFields[f.id]?.trim()) {
          errs[f.id] = `${f.label} is required`;
        }
      }
      if (Object.keys(errs).length > 0) {
        setExtraErrors(errs);
        return;
      }
    }

    setSaving(true);
    try {
      const filteredExtra: Record<string, string> = {};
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
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <motion.div
        initial={{ scale: 0.95, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.95, opacity: 0 }}
        className="card max-w-2xl w-full border-orange/40 max-h-[90vh] overflow-y-auto"
      >
            <div className="flex items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="font-display text-2xl font-bold text-white uppercase flex items-center gap-2">
                  <Dumbbell className="w-5 h-5 text-orange" /> Change Priority Sport
                </h2>
                <p className="text-gray-cool text-xs mt-0.5">
                  Switch to any active sport before creating or joining a squad.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-2 text-gray-cool hover:text-white rounded-lg hover:bg-white/10"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 max-h-72 overflow-y-auto pr-1">
                {sports.map((sport) => {
                  const isActive = selectedId === sport.id;
                  return (
                    <button
                      key={sport.id}
                      type="button"
                      onClick={() => handleSelectSport(sport)}
                      className={`text-left relative rounded-xl overflow-hidden border-2 transition-all aspect-[4/3] ${
                        isActive
                          ? 'border-orange shadow-lg shadow-orange/25 ring-2 ring-orange/30'
                          : 'border-white/10 hover:border-white/30'
                      }`}
                    >
                      {sport.imageUrl && (
                        <img
                          src={optimizeImageUrl(sport.imageUrl, 360)}
                          alt={sport.name}
                          loading="lazy"
                          className="w-full h-full object-cover"
                        />
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-navy/90 via-navy/25 to-transparent" />
                      <div className="absolute bottom-2 left-2.5 right-2.5">
                        <div className="text-white text-xs font-bold leading-tight truncate">
                          {sport.name}
                        </div>
                        <div className="text-amber text-[11px] font-medium flex items-center gap-1">
                          <Users className="w-3 h-3" />
                          {sport.teamCapacity === 1
                            ? 'Solo (1 Player)'
                            : `Team of ${sport.teamCapacity}`}
                        </div>
                      </div>
                      {isActive && (
                        <div className="absolute top-2 right-2 w-5 h-5 bg-orange rounded-full flex items-center justify-center">
                          <Check className="w-3.5 h-3.5 text-white" />
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>

              {selectedSport?.equipmentRequirements && (
                <div className="p-3 rounded-lg bg-white/5 border border-white/10 text-xs text-gray-cool">
                  <span className="text-amber font-semibold">Equipment Note: </span>
                  {selectedSport.equipmentRequirements}
                </div>
              )}

              {selectedSport?.customFields && selectedSport.customFields.length > 0 && (
                <div className="space-y-3 border-t border-white/10 pt-3">
                  <div className="text-xs font-semibold uppercase tracking-wider text-orange">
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
                          <p className="text-red-400 text-xs mt-1">{extraErrors[field.id]}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex gap-3 pt-2 border-t border-white/10">
                <button
                  type="button"
                  onClick={onClose}
                  className="btn-ghost flex-1 border border-white/15 text-sm"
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
}: ChangeSportModalProps) {
  return (
    <AnimatePresence>
      {open && (
        <ChangeSportModalForm
          key={`${student.uid}-${student.selectedSport}`}
          onClose={onClose}
          student={student}
          sports={sports}
        />
      )}
    </AnimatePresence>
  );
}
