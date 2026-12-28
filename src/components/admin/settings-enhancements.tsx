import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, Building2, MapPin, Package, Printer, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { ModernDialog, panelControlCls, panelLabelCls } from "@/components/ui/modern-dialog";
import { ConfirmDialog } from "@/components/tax/record-dialog";
import { TaxTable } from "@/components/tax/tax-workspace";
import { BusinessLogoPicker } from "@/components/business/logo-picker";
import { businessLogoUrl, uploadBusinessLogo } from "@/lib/business-logo";
import { supabase } from "@/integrations/supabase/client";
import { deleteSettingsLocation, findSettingsProducts, getSettings, getSettingsLocations, saveProductThresholds, saveSettingsLocation, saveSettingsPreferences, saveSettingsProfile } from "@/lib/settings.functions";
import { classifyStock, notificationSettingsSchema, profileSettingsSchema, receiptSettingsSchema, resolveStockThresholds, stockSettingsSchema, type NotificationSettings, type ReceiptSettings, type StockSettings } from "@/lib/settings-schema";

const CARD = "rounded-3xl border border-white/15 bg-white/[0.06] p-4 backdrop-blur-xl sm:p-5";
const PRIMARY = "h-9 bg-amber-400 text-black hover:bg-amber-300";
type Profile = Parameters<typeof profileSettingsSchema.parse>[0];
type Location = { id: string; name: string; address: string; phone: string; active: boolean };
type Product = { id: string; name: string; stock_quantity: number; low_stock_threshold: number | null; out_of_stock_threshold: number | null; expiry_warning_days: number | null };
function Section({ title, icon: Icon, children }: { title: string; icon: typeof Building2; children: ReactNode }) {
  return <section className={CARD}><h3 className="mb-4 flex items-center gap-2 font-display text-sm font-semibold uppercase tracking-[0.16em] text-white/60"><Icon className="h-4 w-4 shrink-0" />{title}</h3>{children}</section>;
}
function TextField({ label, value, onChange, type = "text" }: { label: string; value: string | number; onChange: (value: string) => void; type?: string }) {
  return <div className="min-w-0"><Label htmlFor={`setting-${label}`} className={panelLabelCls}>{label}</Label><Input id={`setting-${label}`} type={type} value={value} onChange={(e) => onChange(e.target.value)} className={panelControlCls} /></div>;
}
function Toggle({ label, checked, onChange, disabled = false }: { label: string; checked: boolean; onChange: (value: boolean) => void; disabled?: boolean }) {
  return <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-3"><Label htmlFor={`toggle-${label}`} className="text-sm text-white/75">{label}</Label><Switch id={`toggle-${label}`} checked={checked} onCheckedChange={onChange} disabled={disabled} /></div>;
}
function Pagination({ page, count, setPage }: { page: number; count: number; setPage: (page: number) => void }) {
  return <div className="mt-3 flex items-center justify-between gap-2 text-xs text-white/55"><span>{count} records · page {page}</span><div className="flex gap-2"><Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button><Button size="sm" variant="outline" disabled={page * 20 >= count} onClick={() => setPage(page + 1)}>Next</Button></div></div>;
}

export function SettingsEnhancements() {
  const load = useServerFn(getSettings);
  const saveProfile = useServerFn(saveSettingsProfile);
  const savePreferences = useServerFn(saveSettingsPreferences);
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["settings-enhancements"], queryFn: () => load() });
  const [profile, setProfile] = useState({ business_name: "", business_address: "", phone: "", additional_phones: "", business_email: "", tax_registration_number: "", currency: "TZS", receipt_header: "" });
  const [receipts, setReceipts] = useState<ReceiptSettings>(() => receiptSettingsSchema.parse({}));
  const [stock, setStock] = useState<StockSettings>(() => stockSettingsSchema.parse({}));
  const [notifications, setNotifications] = useState<NotificationSettings>(() => notificationSettingsSchema.parse({}));
  const [logo, setLogo] = useState<string | null>("");
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [logoBusy, setLogoBusy] = useState(false);
  const [preview, setPreview] = useState(false);
  const receiptRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!query.data) return;
    const p = query.data.profile;
    setProfile({ business_name: p.business_name ?? "", business_address: p.business_address ?? "", phone: p.phone ?? "", additional_phones: p.additional_phones, business_email: p.business_email ?? "", tax_registration_number: p.tax_registration_number ?? "", currency: p.currency, receipt_header: p.receipt_header ?? "" });
    setReceipts(query.data.receipts); setStock(query.data.stock); setNotifications(query.data.notifications);
    let alive = true;
    void businessLogoUrl(p.logo_path).then((url) => { if (alive) setLogoUrl(url); });
    return () => { alive = false; };
  }, [query.data]);
  const invalidate = async () => {
    await Promise.all([queryClient.invalidateQueries({ queryKey: ["settings-enhancements"] }), queryClient.invalidateQueries({ queryKey: ["current-account"] }), queryClient.invalidateQueries({ queryKey: ["owner-alerts"] }), queryClient.invalidateQueries({ queryKey: ["settings-products"] })]);
  };
  const profileMutation = useMutation({ mutationFn: saveProfile, onSuccess: async () => { toast.success("Business profile saved"); await invalidate(); }, onError: (e) => toast.error(e.message) });
  const preferencesMutation = useMutation({ mutationFn: savePreferences, onSuccess: async () => { toast.success("Preferences saved"); await invalidate(); }, onError: (e) => toast.error(e.message) });
  const profileField = (key: keyof typeof profile, label: string, type?: string) => <TextField label={label} value={profile[key]} type={type} onChange={(v) => setProfile((p) => ({ ...p, [key]: key === "currency" ? v.toUpperCase() : v }))} />;
  const saveSection = (section: "receipts" | "stock" | "notifications") => {
    try {
      if (section === "receipts") preferencesMutation.mutate({ data: { section, value: receiptSettingsSchema.parse(receipts) } });
      if (section === "stock") preferencesMutation.mutate({ data: { section, value: stockSettingsSchema.parse(stock) } });
      if (section === "notifications") preferencesMutation.mutate({ data: { section, value: notificationSettingsSchema.parse(notifications) } });
    } catch (e) { toast.error(e instanceof Error ? JSON.parse(e.message)?.[0]?.message ?? e.message : "Check the settings values."); }
  };
  const changeLogo = async (next: string | null) => {
    setLogoBusy(true);
    try {
      const path = next ? await uploadBusinessLogo(next) : null;
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) throw new Error("Sign in to update your logo.");
      const { error } = await supabase.from("profiles").update({ logo_path: path }).eq("id", auth.user.id).select("id").single();
      if (error) throw new Error("Could not save the business logo.");
      setLogo(next); toast.success("Business logo saved"); await invalidate();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Could not save logo."); } finally { setLogoBusy(false); }
  };
  const printReceipt = () => {
    if (!receiptRef.current) return;
    const frame = document.createElement("iframe");
    frame.title = "Test receipt print"; frame.style.position = "fixed"; frame.style.width = "0"; frame.style.height = "0"; frame.style.border = "0";
    const size = receipts.paperSize === "A4" ? "A4" : `${receipts.paperSize} auto`;
    frame.onload = () => { frame.contentWindow?.focus(); frame.contentWindow?.print(); };
    frame.srcdoc = `<!doctype html><html><head><title>Test receipt</title><style>@page{size:${size};margin:5mm}body{margin:0;color:#000;background:#fff}img{max-width:100%}</style></head><body>${receiptRef.current.outerHTML}</body></html>`;
    document.body.appendChild(frame);
    frame.contentWindow?.addEventListener("afterprint", () => frame.remove(), { once: true });
  };
  if (query.isPending) return <div className="space-y-4" aria-label="Loading settings"><Skeleton className="h-48 rounded-3xl" /><Skeleton className="h-40 rounded-3xl" /></div>;
  if (query.error) return <div className={CARD}><p className="text-sm text-rose-200">{query.error.message}</p><Button variant="outline" className="mt-3" onClick={() => void query.refetch()}>Retry settings</Button></div>;
  return <div className="space-y-5">
    <Section title="Shop · Business profile" icon={Building2}>
      <div className="grid gap-4 sm:grid-cols-2">{profileField("business_name", "Business name")}{profileField("business_address", "Physical address")}{profileField("phone", "Primary phone")}{profileField("additional_phones", "Additional phone numbers")}{profileField("business_email", "Business email", "email")}{profileField("tax_registration_number", "TIN / Tax registration number")}{profileField("currency", "Currency code")}{profileField("receipt_header", "Receipt header")}</div>
      <div className="mt-4 flex justify-end"><Button className={PRIMARY} disabled={profileMutation.isPending} onClick={() => { const parsed = profileSettingsSchema.safeParse(profile); if (!parsed.success) { toast.error(parsed.error.issues[0]?.message ?? "Check the profile fields."); return; } profileMutation.mutate({ data: parsed.data }); }}>{profileMutation.isPending ? "Saving…" : "Save business profile"}</Button></div>
      <div className="mt-5 border-t border-white/10 pt-4" aria-busy={logoBusy}><BusinessLogoPicker value={logo} existingPath={query.data?.profile.logo_path ?? undefined} onChange={(v) => { if (!logoBusy) void changeLogo(v); }} /></div>
      <p className="mt-4 text-xs text-white/50">Existing legal form, sector, activities, employee and tax-registration fields remain available in <Link to="/m/compliance/profile" className="text-amber-200 underline">Business Profile</Link>.</p>
    </Section>
    <LocationSettings />
    <Section title="Receipts & printing" icon={Printer}>
      <div className="grid gap-4 sm:grid-cols-2"><div><Label htmlFor="paper-size" className={panelLabelCls}>Paper size</Label><Select value={receipts.paperSize} onValueChange={(v) => setReceipts((p) => ({ ...p, paperSize: v as ReceiptSettings["paperSize"] }))}><SelectTrigger id="paper-size" className={panelControlCls}><SelectValue /></SelectTrigger><SelectContent><SelectItem value="80mm">80mm thermal</SelectItem><SelectItem value="58mm">58mm thermal</SelectItem><SelectItem value="A4">A4</SelectItem></SelectContent></Select></div><TextField label="Receipt footer message" value={receipts.footer} onChange={(footer) => setReceipts((p) => ({ ...p, footer }))} /></div>
      <div className="mt-4 grid gap-3 sm:grid-cols-3"><Toggle label="Show logo" checked={receipts.showLogo} onChange={(showLogo) => setReceipts((p) => ({ ...p, showLogo }))} /><Toggle label="Show tax details" checked={receipts.showTax} onChange={(showTax) => setReceipts((p) => ({ ...p, showTax }))} /><Toggle label="Show cashier name" checked={receipts.showCashier} onChange={(showCashier) => setReceipts((p) => ({ ...p, showCashier }))} /></div>
      <p className="mt-3 text-xs text-white/50">Receipt preferences apply to the test print below. Existing invoice and quotation PDFs remain unchanged.</p>
      <div className="mt-4 flex flex-wrap justify-end gap-2"><Button variant="outline" size="sm" onClick={() => setPreview(true)}>Test Print</Button><Button className={PRIMARY} disabled={preferencesMutation.isPending} onClick={() => saveSection("receipts")}>Save receipt settings</Button></div>
    </Section>
    <Section title="Stock & alerts" icon={Package}>
      <div className="grid gap-4 sm:grid-cols-3"><TextField label="Global low-stock threshold" type="number" value={stock.lowStock} onChange={(v) => setStock((p) => ({ ...p, lowStock: Number(v) }))} /><TextField label="Global out-of-stock threshold" type="number" value={stock.outOfStock} onChange={(v) => setStock((p) => ({ ...p, outOfStock: Number(v) }))} /><TextField label="Expiry warning days" type="number" value={stock.expiryDays} onChange={(v) => setStock((p) => ({ ...p, expiryDays: Number(v) }))} /></div>
      <div className="mt-4 grid gap-3 sm:grid-cols-3"><Toggle label="Low-stock warnings" checked={stock.lowEnabled} onChange={(lowEnabled) => setStock((p) => ({ ...p, lowEnabled }))} /><Toggle label="Out-of-stock warnings" checked={stock.outEnabled} onChange={(outEnabled) => setStock((p) => ({ ...p, outEnabled }))} /><Toggle label="Expiry warnings" checked={stock.expiryEnabled} onChange={(expiryEnabled) => setStock((p) => ({ ...p, expiryEnabled }))} /></div>
      <p className="mt-3 text-xs text-white/50">Expiry preferences are saved, but expiry alerts require dated stock batches, which are not recorded by the current inventory.</p>
      <div className="mt-4 flex justify-end"><Button className={PRIMARY} disabled={preferencesMutation.isPending} onClick={() => saveSection("stock")}>Save stock settings</Button></div>
      <ProductAlerts stock={query.data?.stock ?? stock} />
    </Section>
    <Section title="Notifications & owner alerts" icon={Bell}>
      <div className="grid gap-3 sm:grid-cols-2">{([ ["system", "System notifications"], ["updates", "Product updates"], ["offers", "Promotional news"], ["dailySummary", "Daily evening sales summary"], ["criticalStock", "Critical stock alerts"] ] as const).map(([key,label]) => <Toggle key={key} label={label} checked={notifications[key]} onChange={(v) => setNotifications((p) => ({ ...p, [key]: v }))} />)}<Toggle label="Unsynced device warnings" checked={notifications.unsyncedDevices} onChange={(unsyncedDevices) => setNotifications((p) => ({ ...p, unsyncedDevices }))} /></div>
      <div className="mt-4 grid gap-4 sm:grid-cols-2"><TextField label="Daily summary time" type="time" value={notifications.dailyTime} onChange={(dailyTime) => setNotifications((p) => ({ ...p, dailyTime }))} /><TextField label="Time zone" value={notifications.timezone} onChange={(timezone) => setNotifications((p) => ({ ...p, timezone }))} /></div>
      <p className="mt-3 text-xs text-white/50">Owner alerts appear in the notification bell while the app is open. Daily summaries become available after your chosen time. Device-sync warnings and news preferences are saved; device-sync tracking and a news feed are not connected yet.</p>
      <div className="mt-4 flex justify-end"><Button className={PRIMARY} disabled={preferencesMutation.isPending} onClick={() => saveSection("notifications")}>Save notification settings</Button></div>
    </Section>
    <ModernDialog open={preview} onClose={() => setPreview(false)} title="Test receipt preview" description={`${receipts.paperSize} · Printer alignment test, not a sale`} icon={Printer} footer={<Button className={PRIMARY} onClick={printReceipt}>Print preview</Button>}>
      <div ref={receiptRef} style={{ width: receipts.paperSize === "A4" ? "100%" : receipts.paperSize, maxWidth: "100%", margin: "0 auto", background: "white", color: "black", padding: "5mm", boxSizing: "border-box", fontFamily: "monospace", fontSize: "12px", textAlign: "center", overflowWrap: "anywhere" }}>
        {receipts.showLogo && (logo || logoUrl) ? <img src={logo || logoUrl || ""} alt="Business logo" width={120} height={60} style={{ objectFit: "contain", margin: "0 auto 8px" }} /> : null}
        <strong>{profile.business_name}</strong><p>{profile.receipt_header}</p><p>{profile.business_address}</p><p>{[profile.phone, profile.additional_phones].filter(Boolean).join(" · ")}</p>{profile.business_email ? <p>{profile.business_email}</p> : null}
        {receipts.showTax ? <p>TIN: {profile.tax_registration_number || "Not set"}</p> : null}<hr /><p><strong>TEST PRINT — NOT A SALE</strong></p><p>Paper: {receipts.paperSize} · Currency: {profile.currency}</p><p>Printer alignment test</p>{receipts.showCashier ? <p>Cashier: {query.data?.profile.full_name || "Not set"}</p> : null}<hr /><p>{receipts.footer}</p>
      </div>
    </ModernDialog>
  </div>;
}

function LocationSettings() {
  const search = useSearch({ from: "/_authenticated/m/admin/settings" });
  const navigate = useNavigate({ from: "/_authenticated/m/admin/settings" });
  const page = Math.max(1, search.locationsPage ?? 1);
  const load = useServerFn(getSettingsLocations); const save = useServerFn(saveSettingsLocation); const remove = useServerFn(deleteSettingsLocation);
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ["settings-locations",page], queryFn: () => load({ data: { page } }) });
  const [editing, setEditing] = useState<Location | null>(null); const [deleting,setDeleting] = useState<Location | null>(null);
  const [form,setForm] = useState({ name: "", address: "", phone: "", active: true });
  const mutation = useMutation({ mutationFn: save, onSuccess: async () => { toast.success("Location saved"); setEditing(null); await qc.invalidateQueries({ queryKey: ["settings-locations"] }); }, onError: (e) => toast.error(e.message) });
  const deletion = useMutation({ mutationFn: remove, onSuccess: async () => { toast.success("Location deleted"); await qc.invalidateQueries({ queryKey: ["settings-locations"] }); }, onError: (e) => toast.error(e.message) });
  const edit = (row?: Location) => { const v = row ?? { id: "", name: "", address: "", phone: "", active: true }; setEditing(v); setForm({ name:v.name,address:v.address,phone:v.phone,active:v.active }); };
  return <Section title="Shop · Locations" icon={MapPin}>
    <p className="mb-4 text-xs text-white/50">Manage branch contact details. This does not move or split existing inventory or transactions.</p>
    {query.isPending ? <Skeleton className="h-32 rounded-2xl" /> : query.error ? <p className="text-sm text-rose-200">{query.error.message}<Button variant="outline" onClick={() => void query.refetch()}>Retry locations</Button></p> : <><TaxTable rows={query.data?.rows ?? []} columns={[{ key:"name",label:"Location" },{ key:"address",label:"Address", hideOnMobile:true },{ key:"phone",label:"Phone", hideOnMobile:true },{ key:"active",label:"Status",render:(r) => r.active ? "Active" : "Inactive" }]} searchKeys={(r) => `${r.name} ${r.address} ${r.phone}`} onEdit={edit} onDelete={setDeleting} onAdd={() => edit()} addLabel="Add location" empty={{ title:"No locations yet",description:"Add your first business branch.",icon:MapPin }} /><Pagination page={page} count={query.data?.count ?? 0} setPage={(locationsPage) => void navigate({ to:".",search:(prev) => ({ ...prev,locationsPage }) })} /></>}
    <ModernDialog open={editing !== null} onClose={() => setEditing(null)} title={editing?.id ? "Edit location" : "Add location"} icon={MapPin} footer={<Button className={PRIMARY} disabled={mutation.isPending} onClick={() => mutation.mutate({ data: { ...form,...(editing?.id ? { id:editing.id } : {}) } })}>{mutation.isPending ? "Saving…" : "Save location"}</Button>}>
      <div className="space-y-4"><TextField label="Location name" value={form.name} onChange={(name) => setForm((p) => ({...p,name}))} /><TextField label="Location address" value={form.address} onChange={(address) => setForm((p) => ({...p,address}))} /><TextField label="Location phone" value={form.phone} onChange={(phone) => setForm((p) => ({...p,phone}))} /><Toggle label="Active location" checked={form.active} onChange={(active) => setForm((p) => ({...p,active}))} /></div>
    </ModernDialog>
    <ConfirmDialog open={deleting !== null} onClose={() => setDeleting(null)} title="Delete location?" description={`Remove ${deleting?.name ?? "this location"}? Existing sales and stock are not affected.`} onConfirm={() => { if (deleting) deletion.mutate({ data:{id:deleting.id} }); }} />
  </Section>;
}

function ProductAlerts({ stock }: { stock: StockSettings }) {
  const search = useSearch({ from: "/_authenticated/m/admin/settings" }); const navigate = useNavigate({ from:"/_authenticated/m/admin/settings" });
  const page = Math.max(1, search.stockPage ?? 1); const term = search.stockSearch ?? "";
  const load = useServerFn(findSettingsProducts); const save = useServerFn(saveProductThresholds); const qc = useQueryClient();
  const query = useQuery({ queryKey:["settings-products",page,term],queryFn:() => load({data:{page,search:term}}) });
  const [editing,setEditing] = useState<Product | null>(null); const [values,setValues] = useState({ low:"",out:"",expiry:"" });
  const mutation = useMutation({ mutationFn:save,onSuccess:async () => { toast.success("Product alert thresholds saved");setEditing(null);await Promise.all([qc.invalidateQueries({queryKey:["settings-products"]}),qc.invalidateQueries({queryKey:["owner-alerts"]})]); },onError:(e) => toast.error(e.message) });
  return <div className="mt-5 border-t border-white/10 pt-4"><h4 className="text-sm font-medium text-white">Per-product thresholds</h4><p className="mt-1 mb-3 text-xs text-white/50">Leave an override blank to inherit the global threshold. Existing reorder levels are preserved.</p>
    <TextField label="Find product for alerts" value={term} onChange={(stockSearch) => void navigate({to:".",replace:true,search:(prev) => ({...prev,stockSearch,stockPage:1})})} />
    <div className="mt-3">{query.isPending ? <Skeleton className="h-28 rounded-2xl" /> : query.error ? <p className="text-sm text-rose-200">{query.error.message}<Button variant="outline" onClick={() => void query.refetch()}>Retry product alerts</Button></p> : <><TaxTable rows={query.data?.rows ?? []} columns={[{key:"name",label:"Product"},{key:"stock_quantity",label:"Stock"},{key:"threshold",label:"Low / out",render:(p) => { const t=resolveStockThresholds(p,stock);return `${t.lowStock} / ${t.outOfStock}`; }},{key:"status",label:"Status",hideOnMobile:true,render:(p) => classifyStock(p.stock_quantity,resolveStockThresholds(p,stock))}]} searchKeys={(p) => p.name} onEdit={(p) => {setEditing(p);setValues({low:p.low_stock_threshold?.toString() ?? "",out:p.out_of_stock_threshold?.toString() ?? "",expiry:p.expiry_warning_days?.toString() ?? ""});}} empty={{title:"No matching products",description:"Add products in Inventory or change your search.",icon:Package}} /><Pagination page={page} count={query.data?.count ?? 0} setPage={(stockPage) => void navigate({to:".",search:(prev) => ({...prev,stockPage})})} /></>}</div>
    <ModernDialog open={editing!==null} onClose={() => setEditing(null)} title="Product stock alerts" description={editing?.name} icon={Package} footer={<Button className={PRIMARY} disabled={mutation.isPending} onClick={() => {if(editing) mutation.mutate({data:{id:editing.id,low_stock_threshold:values.low === "" ? null:Number(values.low),out_of_stock_threshold:values.out === "" ? null:Number(values.out),expiry_warning_days:values.expiry === "" ? null:Number(values.expiry)}});}}>Save product thresholds</Button>}><div className="space-y-4"><TextField label="Product low-stock override" type="number" value={values.low} onChange={(low) => setValues((p) => ({...p,low}))} /><TextField label="Product out-of-stock override" type="number" value={values.out} onChange={(out) => setValues((p) => ({...p,out}))} /><TextField label="Product expiry-days override" type="number" value={values.expiry} onChange={(expiry) => setValues((p) => ({...p,expiry}))} /></div></ModernDialog>
  </div>;
}
