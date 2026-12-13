import { useState, useCallback, useEffect, useRef } from "react";
import type { ReactNode } from 'react';
import type { StationInfo } from './types/gis';
import { ApiError, createLayer, getLayers, getStations, importLayer, removeLayer, removeFeature, saveFeatures } from './api';
import type {
  BaseLayerId,
  CustomLayer,
  DrawingMeta,
  GisFeature,
  SelectedFeature,
} from "./types/gis";
import { Toolbar } from "./components/Toolbar";
import { MapView } from "./components/MapView";
import { FeatureInfo } from "./components/FeatureInfo";
import { LayerCreator } from "./components/LayerCreator";
import { LayerImporter } from "./components/LayerImporter";
import { DrawingForm } from "./components/DrawingForm";
import "./index.css";

function App({ projectId, sessionControls, onSessionLost }: { projectId: number; sessionControls: ReactNode; onSessionLost: () => void }) {
  const [baseLayerActive, setBaseLayerActive] = useState<
    Record<BaseLayerId, boolean>
  >({
    city: true,
    state: false,
  });
  const [customLayers, setCustomLayers] = useState<CustomLayer[]>([]);
  const [selectedFeature, setSelectedFeature] =
    useState<SelectedFeature>(null);
  const [drawingMeta, setDrawingMeta] = useState<DrawingMeta>({
    targetLayerId: "",
    featureName: "",
    featureFields: "",
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [layerCreatorOpen, setLayerCreatorOpen] = useState(false);
  const [layerImporterOpen, setLayerImporterOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);

  const [stations, setStations] = useState<StationInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const writeLock = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    Promise.all([getLayers(projectId), getStations(projectId)]).then(([layers, rows]) => {
      if (mounted.current) { setCustomLayers(layers); setStations(rows); }
    }).catch(e => { if (mounted.current) setFormError(e.message); })
      .finally(() => { if (mounted.current) setLoading(false); });
    return () => { mounted.current = false; };
  }, [projectId]);
  const fail = useCallback((e: unknown) => {
    if (!mounted.current) return;
    if (e instanceof ApiError && e.status === 401) onSessionLost();
    else setFormError(e instanceof Error ? e.message : 'ذخیره ناموفق بود.');
  }, [onSessionLost]);
  const handleDrawCreated = useCallback(async (feature: GisFeature, layerId: string) => {
    if (writeLock.current) { setFormError('ابتدا منتظر پایان ذخیره بمانید.'); return; }
    const layer = customLayers.find(l => l.id === layerId);
    if (!layer) return;
    writeLock.current = true; setBusy(true); setFormError(null);
    try {
      const [saved] = await saveFeatures(layer, [feature]);
      if (!mounted.current) return;
      setCustomLayers(rows => rows.map(l => l.id === layerId ? { ...l, visible: true, features: [...l.features, saved] } : l));
      setSelectedFeature({properties:saved.properties,geometryType:saved.geometry.type});
      setDrawingMeta(prev => ({...prev, featureName:'',featureFields:'',stationId:undefined}));
    } catch (e) { fail(e); }
    finally { writeLock.current = false; if (mounted.current) setBusy(false); }
  }, [customLayers, fail]);

  const handleToggleBase = (id: BaseLayerId) => {
    setBaseLayerActive((prev) => ({ ...prev, [id]: !prev[id] }));
    setSelectedFeature((prev) =>
      prev?.properties.layer === id ? null : prev
    );
  };

  const handleToggleCustom = (id: string) => {
    setCustomLayers((prev) =>
      prev.map((l) => (l.id === id ? { ...l, visible: !l.visible } : l))
    );
  };

  const handleRemoveCustom = async (id: string) => {
    if (writeLock.current || !window.confirm('لایه و عارضه‌های آن حذف شوند؟ اطلاعات ایستگاه حذف نمی‌شود.')) return;
    writeLock.current = true; setBusy(true);
    try {
      await removeLayer(id);
      if (!mounted.current) return;
      setCustomLayers(rows => rows.filter(l => l.id !== id));
      setSelectedFeature(null);
      setDrawingMeta(prev => prev.targetLayerId === id ? {...prev,targetLayerId:'',stationId:undefined} : prev);
    } catch (e) { fail(e); }
    finally { writeLock.current = false; if (mounted.current) setBusy(false); }
  };

  const handleCreateLayer = async (name: string, color: string, kind: 'general' | 'station') => {
    if (writeLock.current) return;
    writeLock.current = true; setBusy(true); setFormError(null);
    try {
      const saved = await createLayer(projectId, {name,color,kind});
      if (!mounted.current) return;
      const id = String(saved.id);
      setCustomLayers(rows => [...rows,{...saved,id,visible:true,features:[]}]);
      setDrawingMeta(prev => ({...prev,targetLayerId:id,stationId:undefined}));
      setLayerCreatorOpen(false);
    } catch (e) { fail(e); }
    finally { writeLock.current = false; if (mounted.current) setBusy(false); }
  };

  const handleImportLayer = async (payload: { name:string; color:string; features:GisFeature[] }) => {
    if (writeLock.current) return {ok:false,message:'ابتدا منتظر پایان ذخیره بمانید.'};
    if (payload.features.length > 500) return {ok:false,message:'حداکثر ۵۰۰ عارضه در هر فایل مجاز است.'};
    writeLock.current = true; setBusy(true);
    try {
      await importLayer(projectId, payload);
      const layers = await getLayers(projectId);
      if (mounted.current) { setCustomLayers(layers); setLayerImporterOpen(false); setFormError(null); }
      return {ok:true};
    } catch (e) { fail(e); return {ok:false,message:e instanceof Error ? e.message : 'ورود لایه ناموفق بود.'}; }
    finally { writeLock.current = false; if (mounted.current) setBusy(false); }
  };
  const handleRemoveFeature = async () => {
    const feature = selectedFeature;
    if (!feature || feature.properties.layer !== 'custom' || writeLock.current ||
      !window.confirm('این عارضه از نقشه حذف شود؟ ایستگاه حذف نمی‌شود.')) return;
    writeLock.current = true; setBusy(true);
    try {
      await removeFeature(feature.properties.id);
      if (mounted.current) {
        setCustomLayers(rows => rows.map(l => ({...l,features:l.features.filter(f => f.properties.id !== feature.properties.id)})));
        setSelectedFeature(null);
      }
    } catch (e) { fail(e); }
    finally { writeLock.current = false; if (mounted.current) setBusy(false); }
  };

  return (
    <div dir="rtl" className="flex h-screen w-screen overflow-hidden bg-nord-bg">
      {/* ── Sidebar ── */}
      <aside
        className={`
          flex flex-col bg-nord-sidebar border-l border-nord-border
          transition-all duration-300 ease-in-out z-20 order-2 flex-shrink-0
          ${sidebarOpen ? "w-80" : "w-0 overflow-hidden"}
        `}
      >
        <Toolbar
          baseLayerActive={baseLayerActive}
          onToggleBase={handleToggleBase}
          customLayers={customLayers}
          onToggleCustom={handleToggleCustom}
          onRemoveCustom={handleRemoveCustom}
          onOpenCreate={() => setLayerCreatorOpen(true)}
          onOpenImport={() => setLayerImporterOpen(true)}
        />
        <DrawingForm
          stations={stations}
          meta={drawingMeta}
          onChange={setDrawingMeta}
          customLayers={customLayers}
          error={formError}
        />
        {selectedFeature && (
          <FeatureInfo
            key={selectedFeature.properties.id}
            onDelete={selectedFeature.properties.layer === 'custom' ? handleRemoveFeature : undefined}
            busy={busy}
            feature={selectedFeature}
            onClose={() => setSelectedFeature(null)}
          />
        )}
      </aside>

      {/* ── Main area ── */}
      <div className="flex flex-col flex-1 order-1 min-w-0">
        {/* Topbar */}
        <header
          className="flex items-center justify-between h-14 px-5 bg-nord-sidebar
                      border-b border-nord-border z-10 flex-shrink-0"
        >
          <div className="flex items-center gap-3">
            {/* logo / brand */}
            <div
              className="w-9 h-9 rounded-xl bg-gradient-to-br from-nord-frost3/20 to-nord-frost4/20
                          flex items-center justify-center"
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="text-nord-frost2"
              >
                <circle cx="12" cy="12" r="10" />
                <path d="M2 12h20" />
                <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
              </svg>
            </div>
            <div className="flex flex-col">
              <h1 className="text-base font-semibold text-nord-text leading-tight">
                سامانه GIS
              </h1>
              {/* <div className="flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-nord-green animate-pulse" />
                <span className="text-xs text-nord-dim">آنلاین</span>
              </div> */}
            </div>
          </div>

          {/* actions */}
          <div className="flex items-center gap-2">
            {sessionControls}
            {/* coordinates badge */}
            <div
              className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-lg
                          bg-nord-card/60 border border-nord-border/50 text-xs text-nord-dim font-mono"
            >
              <svg
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                className="text-nord-frost3"
              >
                <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z" />
                <circle cx="12" cy="10" r="3" />
              </svg>
              35.70°N, 51.40°E
            </div>

            {/* toggle sidebar */}
            <button
              onClick={() => setSidebarOpen((p) => !p)}
              className="flex items-center gap-2 px-3 py-2 rounded-xl text-sm text-nord-muted
                         hover:bg-nord-hover hover:text-nord-text transition-all duration-200
                         border border-transparent hover:border-nord-border/50 cursor-pointer"
            >
              {sidebarOpen ? "بستن پنل" : "باز کردن پنل"}
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              >
                {sidebarOpen ? (
                  <path d="M15 18l-6-6 6-6" />
                ) : (
                  <path d="M9 18l6-6-6-6" />
                )}
              </svg>
            </button>
          </div>
        </header>

        {/* Map */}
        <div className="flex-1 relative overflow-hidden">
          {(loading || busy) && <div role="status" className="absolute top-2 left-2 z-[1000] rounded bg-nord-sidebar p-2 text-sm text-nord-text">{loading ? 'در حال دریافت نقشه...' : 'در حال ذخیره...'}</div>}
          <MapView
            baseLayerActive={baseLayerActive}
            customLayers={customLayers}
            drawingMeta={drawingMeta}
            onSelectFeature={setSelectedFeature}
            onDrawCreated={handleDrawCreated}
            onDrawError={setFormError}
          />
        </div>
      </div>

      {/* ── Layer Creator Modal — uses Portal, rendered outside this DOM tree ── */}
      <LayerCreator
        key={String(layerCreatorOpen)}
        busy={busy}
        error={formError}
        open={layerCreatorOpen}
        onClose={() => setLayerCreatorOpen(false)}
        onCreate={handleCreateLayer}
      />
      <LayerImporter
        open={layerImporterOpen}
        existingLayerNames={customLayers.map((layer) => layer.name)}
        onClose={() => setLayerImporterOpen(false)}
        onImport={handleImportLayer}
      />
    </div>
  );
}

export default App;
