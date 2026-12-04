import { useCallback, useEffect, useState } from 'react';
import {
  DEFAULT_EVENT_SETTINGS,
  getEventSettings,
  updateEventSettings,
} from '../../lib/firestore';
import {
  useAppStore,
  type EventSettings,
} from '../../store/appStore';
import AdminLayout from '../../components/layout/AdminLayout';
import {
  AlertCircle,
  Save,
  Loader2,
  Globe,
  RefreshCw,
  Sparkles,
  CheckCircle,
} from 'lucide-react';
import { getDisplayEventTitle } from '../../utils/helpers';
import toast from 'react-hot-toast';

export default function AdminSettings() {
  const { user, setEventSettings } = useAppStore();
  const [form, setForm] = useState<EventSettings>(DEFAULT_EVENT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadSettings = useCallback(async (force = false) => {
    setLoading(true);
    setLoadError(null);
    try {
      const settings = await getEventSettings(force);
      setForm(settings);
    } catch {
      setLoadError('Failed to load event settings cleanly. Tap Retry before saving.');
      toast.error('Failed to load settings');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    getEventSettings(false)
      .then((settings) => {
        if (!active) return;
        setForm(settings);
        setLoadError(null);
      })
      .catch(() => {
        if (active) {
          setLoadError('Failed to load event settings cleanly. Tap Retry before saving.');
          toast.error('Failed to load settings');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSave = async () => {
    if (!form.tempEventName.trim()) {
      toast.error('Event Title cannot be empty');
      return;
    }
    setSaving(true);
    try {
      const normalizedForm: EventSettings = { ...form, authorizedDomains: [] };
      await updateEventSettings(normalizedForm, user?.uid);
      setForm(normalizedForm);
      setEventSettings(normalizedForm);
      toast.success('Event settings saved and published!');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  const { title: previewTitle, isOfficial } = getDisplayEventTitle(form);

  if (loading) {
    return (
      <AdminLayout>
        <div className="flex items-center justify-center py-24">
          <Loader2 className="w-8 h-8 animate-spin text-forest" />
        </div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout>
      <div className="max-w-5xl space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-forest uppercase">
              Event Settings
            </h1>
            <p className="text-charcoal-muted text-sm">
              Configure event title, kickoff countdown, contact links, open registration access, and control switches
            </p>
          </div>
          <button type="button" onClick={handleSave} disabled={saving} className="btn-primary text-sm px-6 py-3">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            {saving ? 'Saving...' : 'Save All Settings'}
          </button>
        </div>

        {loadError && (
          <div
            role="alert"
            className="p-3.5 rounded-2xl bg-terracotta/12 border border-terracotta/40 text-terracotta-dark text-xs flex flex-wrap items-center justify-between gap-3"
          >
            <span className="flex items-center gap-2 font-medium">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              {loadError}
            </span>
            <button
              type="button"
              onClick={() => void loadSettings(true)}
              className="btn-secondary text-xs py-1.5 px-3 min-h-[34px]"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Retry
            </button>
          </div>
        )}

        {/* Dedicated Event Title Section */}
        <div className="rounded-2xl">
          <div className="card border-gold/45">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
            <div className="flex items-center gap-2.5">
              <Sparkles className="w-5 h-5 text-gold-ink" />
              <h2 className="text-forest font-display text-xl uppercase">Event Title Configuration</h2>
            </div>
            <div className="flex items-center gap-2 text-xs bg-cream border border-stone px-3 py-1.5 rounded-full">
              <span className="text-charcoal-muted">Live Header Preview:</span>
              <span className="text-forest font-bold uppercase">{previewTitle}</span>
              <span className={`badge ${isOfficial ? 'badge-green' : 'badge-gold'} text-[10px]`}>
                {isOfficial ? 'Official' : 'Temporary'}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="label">Temporary Event Identity *</label>
              <input
                value={form.tempEventName}
                onChange={(e) => setForm((f) => ({ ...f, tempEventName: e.target.value }))}
                className="input-field"
                placeholder="RETRO"
              />
              <p className="text-xs text-charcoal-muted mt-1">
                Displayed across the site until an official title is published.
              </p>
            </div>

            <div>
              <label className="label">Official Event Title (Optional)</label>
              <input
                value={form.officialEventTitle}
                onChange={(e) => setForm((f) => ({ ...f, officialEventTitle: e.target.value }))}
                className="input-field"
                placeholder="Enter finalized official event title..."
              />
              <label className="flex items-center gap-2.5 mt-2.5 text-xs text-charcoal cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(form.officialTitlePublished)}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, officialTitlePublished: e.target.checked }))
                  }
                />
                Publish Official Event Title publicly (overrides temporary title)
              </label>
            </div>

            <div className="md:col-span-2">
              <label className="label">Event Description</label>
              <textarea
                value={form.eventDescription}
                onChange={(e) => setForm((f) => ({ ...f, eventDescription: e.target.value }))}
                className="input-field resize-none"
                rows={2}
              />
            </div>

            <div>
              <label className="label">Event Date</label>
              <input
                type="date"
                value={form.eventDate}
                onChange={(e) => setForm((f) => ({ ...f, eventDate: e.target.value }))}
                className="input-field"
              />
            </div>

            <div>
              <label className="label">Countdown Target (IST / Asia/Kolkata ISO)</label>
              <input
                value={form.countdownTarget}
                onChange={(e) => setForm((f) => ({ ...f, countdownTarget: e.target.value }))}
                className="input-field font-mono text-sm"
                placeholder="YYYY-MM-DDTHH:mm:ss+05:30"
              />
            </div>
          </div>
          </div>
        </div>

        {/* Event Contact & Official WhatsApp */}
        <div className="card">
          <h2 className="text-forest font-display text-xl uppercase mb-4">
            Event Contact &amp; Official WhatsApp
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="label">Organizer Tagline</label>
              <input
                value={form.clubInfo}
                onChange={(e) => setForm((f) => ({ ...f, clubInfo: e.target.value }))}
                className="input-field"
                placeholder="RETRO Event Operations"
              />
            </div>
            <div>
              <label className="label">Sub-label (Optional)</label>
              <input
                value={form.collegeName}
                onChange={(e) => setForm((f) => ({ ...f, collegeName: e.target.value }))}
                className="input-field"
                placeholder="Optional venue or city label"
              />
            </div>
            <div>
              <label className="label">Contact Email</label>
              <input
                value={form.contactEmail}
                onChange={(e) => setForm((f) => ({ ...f, contactEmail: e.target.value }))}
                className="input-field"
                type="email"
              />
            </div>
            <div>
              <label className="label">Contact Phone</label>
              <input
                value={form.contactPhone}
                onChange={(e) => setForm((f) => ({ ...f, contactPhone: e.target.value }))}
                className="input-field"
                placeholder="+91 ..."
              />
            </div>
            <div className="md:col-span-2">
              <label className="label">Official WhatsApp Group Invitation Link</label>
              <input
                value={form.whatsappLink}
                onChange={(e) => setForm((f) => ({ ...f, whatsappLink: e.target.value }))}
                className="input-field"
                placeholder="https://chat.whatsapp.com/..."
              />
            </div>
          </div>
        </div>

        {/* Registration Availability & Access */}
        <div className="grid md:grid-cols-2 gap-6">
          <div className="card space-y-3">
            <h2 className="text-forest font-display text-xl uppercase flex items-center gap-2">
              <Globe className="w-5 h-5 text-forest" /> Open Email Registration Access
            </h2>
            <p className="text-charcoal-muted text-xs leading-relaxed">
              RETRO accepts any valid email address across Gmail, Outlook, Yahoo, iCloud, Proton, personal domains, or institutional domains for registration and Google Sign-In.
            </p>
            <div className="p-3 rounded-xl bg-success/10 border border-success/25 text-xs text-forest font-medium flex items-center gap-2">
              <CheckCircle className="w-4 h-4 text-success flex-shrink-0" />
              Domain restriction disabled — open to all valid email domains.
            </div>
          </div>

          <div className="card space-y-4">
            <h2 className="text-forest font-display text-xl uppercase mb-2 flex items-center gap-2">
              <CheckCircle className="w-5 h-5 text-success" /> Registration & Auth Switches
            </h2>
            {[
              {
                key: 'registrationOpen' as const,
                title: 'Student Registration Open',
                desc: 'Allow new students to create accounts',
              },
              {
                key: 'sportRegistrationOpen' as const,
                title: 'Sport Selection Open',
                desc: 'Allow choosing sports during registration',
              },
              {
                key: 'emailPasswordAuthEnabled' as const,
                title: 'Email & Password Login Enabled',
                desc: 'Allow password login & signup forms alongside Google Sign-In (strictly enforces email verification)',
              },
            ].map((toggle) => (
              <div
                key={toggle.key}
                className="flex items-center justify-between gap-4 p-3 rounded-xl bg-cream border border-stone"
              >
                <div>
                  <div className="text-charcoal text-sm font-semibold">{toggle.title}</div>
                  <div className="text-charcoal-muted text-xs">{toggle.desc}</div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={Boolean(form[toggle.key])}
                  aria-label={toggle.title}
                  onClick={() => setForm((f) => ({ ...f, [toggle.key]: !f[toggle.key] }))}
                  className={`w-12 h-6 rounded-full transition-all flex-shrink-0 ${
                    form[toggle.key] ? 'bg-success' : 'bg-stone-dark'
                  }`}
                >
                  <div
                    className={`w-5 h-5 bg-white rounded-full shadow transition-all mx-0.5 ${
                      form[toggle.key] ? 'translate-x-6' : ''
                    }`}
                  />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}
