import { useEffect, useState } from 'react';
import {
  DEFAULT_EVENT_SETTINGS,
  getAdminUsers,
  getAuditLogs,
  getEventSettings,
  updateEventSettings,
  upsertAdminUser,
} from '../../lib/firestore';
import {
  useAppStore,
  type AdminUserRecord,
  type AuditLogRecord,
  type EventSettings,
} from '../../store/appStore';
import AdminLayout from '../../components/layout/AdminLayout';
import Tilt3DCard from '../../components/ui/Tilt3DCard';
import {
  Save,
  Loader2,
  Plus,
  X,
  Shield,
  Globe,
  History,
  Sparkles,
  CheckCircle,
} from 'lucide-react';
import { formatDateTime, getDisplayEventTitle } from '../../utils/helpers';
import toast from 'react-hot-toast';

export default function AdminSettings() {
  const { user, setEventSettings } = useAppStore();
  const [form, setForm] = useState<EventSettings>(DEFAULT_EVENT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [newDomain, setNewDomain] = useState('');
  const [admins, setAdmins] = useState<AdminUserRecord[]>([]);
  const [logs, setLogs] = useState<AuditLogRecord[]>([]);

  const [newAdminUid, setNewAdminUid] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [addingAdmin, setAddingAdmin] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [settings, adminList, logList] = await Promise.all([
        getEventSettings(),
        getAdminUsers(),
        getAuditLogs(30),
      ]);
      setForm(settings);
      setAdmins(adminList);
      setLogs(logList);
    } catch {
      toast.error('Failed to load settings');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    Promise.all([getEventSettings(), getAdminUsers(), getAuditLogs(30)])
      .then(([settings, adminList, logList]) => {
        if (!active) return;
        setForm(settings);
        setAdmins(adminList);
        setLogs(logList);
      })
      .catch(() => {
        if (active) toast.error('Failed to load settings');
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
      toast.error('Temporary Event Name cannot be empty');
      return;
    }
    setSaving(true);
    try {
      await updateEventSettings(form, user?.uid);
      setEventSettings(form);
      toast.success('Event settings saved and published!');
      const logList = await getAuditLogs(30);
      setLogs(logList);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  const addDomain = () => {
    const clean = newDomain.trim().toLowerCase().replace(/^@/, '');
    if (!clean || !clean.includes('.')) {
      toast.error('Enter a valid domain like ritchennai.edu.in');
      return;
    }
    if (form.authorizedDomains.includes(clean)) {
      toast.error('Domain already added');
      return;
    }
    setForm((f) => ({ ...f, authorizedDomains: [...f.authorizedDomains, clean] }));
    setNewDomain('');
  };

  const removeDomain = (domain: string) => {
    setForm((f) => ({
      ...f,
      authorizedDomains: f.authorizedDomains.filter((d) => d !== domain),
    }));
  };

  const handleAddAdmin = async () => {
    if (!newAdminUid.trim() || !newAdminEmail.trim()) {
      toast.error('Enter both Firebase Auth UID and email');
      return;
    }
    setAddingAdmin(true);
    try {
      await upsertAdminUser(newAdminUid.trim(), newAdminEmail.trim(), 'admin', 'active', user?.uid);
      toast.success('Administrator added');
      setNewAdminUid('');
      setNewAdminEmail('');
      await loadAll();
    } catch {
      toast.error('Failed to add administrator');
    } finally {
      setAddingAdmin(false);
    }
  };

  const toggleAdminStatus = async (admin: AdminUserRecord) => {
    if (admin.uid === user?.uid) {
      toast.error('You cannot deactivate your own admin account');
      return;
    }
    const next = admin.status === 'active' ? 'inactive' : 'active';
    await upsertAdminUser(admin.uid, admin.email, admin.role, next, user?.uid);
    toast.success(`Admin ${next}`);
    await loadAll();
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
              Event Settings & Governance
            </h1>
            <p className="text-charcoal-muted text-sm">
              Manage official event title, countdown target, WhatsApp link, domains, and admin access
            </p>
          </div>
          <button type="button" onClick={handleSave} disabled={saving} className="btn-primary text-sm px-6 py-3">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            {saving ? 'Saving...' : 'Save All Settings'}
          </button>
        </div>

        {/* Dedicated Event Title Section */}
        <Tilt3DCard maxTilt={2} scale={1.003} glowColor="rgba(198, 154, 69, 0.14)" className="rounded-2xl">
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
                placeholder="RETRO 26"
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
                placeholder="2026-12-06T08:00:00+05:30"
              />
            </div>
          </div>
          </div>
        </Tilt3DCard>

        {/* Club, College, Contact & WhatsApp */}
        <div className="card">
          <h2 className="text-forest font-display text-xl uppercase mb-4">
            UBA Club, Contact & Official WhatsApp
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="label">College Name</label>
              <input
                value={form.collegeName}
                onChange={(e) => setForm((f) => ({ ...f, collegeName: e.target.value }))}
                className="input-field"
              />
            </div>
            <div>
              <label className="label">UBA Club Information</label>
              <input
                value={form.clubInfo}
                onChange={(e) => setForm((f) => ({ ...f, clubInfo: e.target.value }))}
                className="input-field"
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

        {/* Registration Availability & Domains */}
        <div className="grid md:grid-cols-2 gap-6">
          <div className="card">
            <h2 className="text-forest font-display text-xl uppercase mb-4 flex items-center gap-2">
              <Globe className="w-5 h-5 text-forest" /> Authorized Email Domains
            </h2>
            <p className="text-charcoal-muted text-xs mb-4">
              Only student emails matching these domains (and their department subdomains, e.g. @cse.ritchennai.edu.in, @ece.ritchennai.edu.in under ritchennai.edu.in) are accepted for Google Sign-In and registration.
            </p>
            <div className="flex flex-wrap gap-2 mb-4">
              {form.authorizedDomains.map((d) => (
                <span
                  key={d}
                  className="inline-flex items-center gap-1.5 bg-forest/10 border border-forest/25 text-forest px-3 py-1 rounded-full text-xs font-medium"
                >
                  @{d}
                  <button
                    type="button"
                    onClick={() => removeDomain(d)}
                    aria-label={`Remove domain ${d}`}
                    className="hover:text-terracotta transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </span>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                value={newDomain}
                onChange={(e) => setNewDomain(e.target.value)}
                className="input-field py-2 text-sm flex-1"
                placeholder="e.g. ritchennai.edu.in"
              />
              <button type="button" onClick={addDomain} className="btn-secondary py-2 px-4 text-xs">
                <Plus className="w-4 h-4" /> Add
              </button>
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
                desc: 'Allow password auth alongside Google Sign-In',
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

        {/* Admin Account Management */}
        <div className="card">
          <h2 className="text-forest font-display text-xl uppercase mb-4 flex items-center gap-2">
            <Shield className="w-5 h-5 text-forest" /> Admin Account Management
          </h2>

          <div className="grid sm:grid-cols-12 gap-2.5 mb-5 p-3.5 rounded-xl bg-cream border border-stone">
            <input
              value={newAdminUid}
              onChange={(e) => setNewAdminUid(e.target.value)}
              className="input-field py-2 text-xs sm:col-span-5 font-mono"
              placeholder="Firebase Auth UID"
            />
            <input
              value={newAdminEmail}
              onChange={(e) => setNewAdminEmail(e.target.value)}
              className="input-field py-2 text-xs sm:col-span-5"
              placeholder="Admin Email"
            />
            <button
              type="button"
              onClick={handleAddAdmin}
              disabled={addingAdmin}
              className="btn-secondary py-2 text-xs sm:col-span-2"
            >
              {addingAdmin ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Add Admin'}
            </button>
          </div>

          <div className="space-y-2">
            {admins.map((a) => (
              <div
                key={a.uid}
                className="flex items-center justify-between gap-3 p-3 rounded-xl bg-cream border border-stone text-xs"
              >
                <div className="min-w-0">
                  <div className="text-charcoal font-semibold truncate">{a.email}</div>
                  <div className="text-charcoal-muted font-mono text-[11px] truncate">UID: {a.uid}</div>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <span className={`badge ${a.status === 'active' ? 'badge-green' : 'badge-terracotta'}`}>
                    {a.status}
                  </span>
                  {a.uid !== user?.uid && (
                    <button
                      type="button"
                      onClick={() => toggleAdminStatus(a)}
                      className="btn-secondary py-1 px-2.5 text-xs"
                    >
                      {a.status === 'active' ? 'Revoke' : 'Restore'}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Audit Logs */}
        <div className="card">
          <h2 className="text-forest font-display text-xl uppercase mb-4 flex items-center gap-2">
            <History className="w-5 h-5 text-gold-ink" /> Recent Administrative Audit Logs
          </h2>
          {logs.length === 0 ? (
            <div className="text-charcoal-muted text-sm py-6 text-center">No audit events recorded yet</div>
          ) : (
            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {logs.map((log) => (
                <div
                  key={log.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-xl bg-cream border border-stone text-xs"
                >
                  <div>
                    <span className="badge badge-forest mr-2">{log.action}</span>
                    <span className="text-charcoal font-medium">{log.summary}</span>
                  </div>
                  <div className="text-charcoal-muted whitespace-nowrap">
                    {formatDateTime(log.timestamp)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AdminLayout>
  );
}
