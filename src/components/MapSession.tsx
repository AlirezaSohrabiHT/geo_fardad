import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { getMe, getProjects, logout, mapLogin } from '../api';
import MapApp from '../App';

export default function MapSession() {
  const [projects, setProjects] = useState<{id:number;name:string}[] | null>(null);
  const [project, setProject] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const load = async () => {
    const user = await getMe();
    if (!user.can_use_map) throw new Error('دسترسی به نقشه برای حساب شما فعال نیست.');
    const rows = await getProjects();
    setProjects(rows);
    setProject(rows[0] ? String(rows[0].id) : '');
  };
  useEffect(() => {
    if (!localStorage.getItem('geo_token')) { setBusy(false); return; }
    let active = true;
    getMe().then(async user => {
      if (!user.can_use_map) throw new Error('دسترسی به نقشه برای حساب شما فعال نیست.');
      const rows = await getProjects();
      if (active) { setProjects(rows); setProject(rows[0] ? String(rows[0].id) : ''); }
    }).catch(e => { if (active) setError(e.message); }).finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, []);
  const login = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setError('');
    try { await mapLogin(phone, password); await load(); setPassword(''); }
    catch (e) { setError(e instanceof Error ? e.message : 'ورود ناموفق بود.'); }
    finally { setBusy(false); }
  };
  const exit = () => { logout(); setProjects(null); setProject(''); setError(''); setPassword(''); };
  if (!projects) return <div dir="rtl" className="min-h-screen flex items-center justify-center bg-nord-bg text-nord-text p-5">
    <form className="w-full max-w-sm bg-nord-sidebar border border-nord-border rounded-2xl p-6 flex flex-col gap-4" onSubmit={login}>
      <h1 className="text-lg font-semibold">ورود به نقشه فرداد نیرو</h1>
      <p className="text-xs text-nord-dim">با حساب فرداد نیرو و دسترسی فعال نقشه وارد شوید.</p>
      <label className="text-sm">شماره موبایل<input className="mt-2 w-full" name="phone" dir="ltr" inputMode="numeric" autoComplete="username" required pattern="09[0-9]{9}" maxLength={11} value={phone}
        onChange={e => setPhone(e.target.value.replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))))} /></label>
      <label className="text-sm">رمز عبور<input className="mt-2 w-full" name="password" type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} /></label>
      {error && <p role="alert" className="text-sm text-nord-red">{error}</p>}
      <button disabled={busy} className="rounded-xl bg-nord-frost4 text-white p-3 disabled:opacity-50">{busy ? 'در حال بررسی...' : 'ورود'}</button>
    </form>
  </div>;
  const controls = <div className="flex items-center gap-2 min-w-0 text-sm">
    <label className="sr-only" htmlFor="map-project">پروژه</label>
    <select id="map-project" value={project} onChange={e => setProject(e.target.value)} className="max-w-40 sm:max-w-60">
      {!projects.length && <option value="">پروژه‌ای ندارید</option>}
      {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
    </select><button onClick={exit} className="text-nord-dim">خروج</button>
  </div>;
  if (!project) return <div dir="rtl" className="p-6 bg-nord-bg min-h-screen text-nord-text">{controls}<p className="mt-5">ابتدا در فرداد نیرو پروژه ایجاد کنید، سپس این صفحه را بازخوانی کنید.</p></div>;
  return <MapApp key={project} projectId={Number(project)} sessionControls={controls} onSessionLost={exit} />;
}
