import { useEffect, useRef, useState } from "react";
import { Experience } from "./engine/Experience";
import type { JourneySettings, Scenery, TimeOfDay, ViewMode, Weather } from "./types";

const DEFAULTS: JourneySettings = {
  scenery: "forest",
  weather: "clear",
  timeOfDay: "morning",
  viewMode: "real3d",
};

const sceneryOptions: { value: Scenery; label: string }[] = [
  { value: "forest", label: "Forest" },
  { value: "ocean", label: "Ocean" },
  { value: "mountain", label: "Mountain" },
  { value: "countryside", label: "Countryside" },
  { value: "snow-village", label: "Snow village" },
  { value: "lake", label: "Lake" },
];
const weatherOptions: { value: Weather; label: string }[] = [
  { value: "clear", label: "Clear" },
  { value: "rain", label: "Rain" },
  { value: "snow", label: "Snow" },
  { value: "fog", label: "Fog" },
  { value: "storm", label: "Storm" },
];
const timeOptions: { value: TimeOfDay; label: string }[] = [
  { value: "morning", label: "Morning" },
  { value: "day", label: "Day" },
  { value: "sunset", label: "Sunset" },
  { value: "night", label: "Night" },
];

export default function App() {
  const hostRef = useRef<HTMLDivElement>(null);
  const experienceRef = useRef<Experience | null>(null);
  const [settings, setSettings] = useState(DEFAULTS);
  const [panelOpen, setPanelOpen] = useState(false);

  useEffect(() => {
    if (!hostRef.current) return;
    const experience = new Experience(hostRef.current);
    experienceRef.current = experience;
    return () => {
      experience.dispose();
      experienceRef.current = null;
    };
  }, []);

  useEffect(() => { experienceRef.current?.setScenery(settings.scenery); }, [settings.scenery]);
  useEffect(() => { experienceRef.current?.setWeather(settings.weather); }, [settings.weather]);
  useEffect(() => { experienceRef.current?.setTimeOfDay(settings.timeOfDay); }, [settings.timeOfDay]);
  useEffect(() => { experienceRef.current?.setViewMode(settings.viewMode); }, [settings.viewMode]);

  const update = <K extends keyof JourneySettings>(key: K, value: JourneySettings[K]) => {
    setSettings((current) => ({ ...current, [key]: value }));
  };

  return (
    <main className="experience-shell">
      <div className="scene-host" ref={hostRef} />
      <div className="vignette" aria-hidden="true" />
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">W</span>
          <span><strong>WINDOW JOURNEY</strong><small>A little pause between places</small></span>
        </div>
        <button className="icon-button" onClick={() => setPanelOpen((open) => !open)} aria-expanded={panelOpen} aria-label="Open journey settings">
          <span className="settings-glyph">☷</span>
        </button>
      </header>

      <div className="scene-caption">
        <span className="eyebrow">YOUR WINDOW, YOUR WORLD</span>
        <h1>{sceneryOptions.find((option) => option.value === settings.scenery)?.label}</h1>
        <p>{settings.timeOfDay} · {settings.weather}</p>
      </div>

      <div className="bottom-controls">
        <div className="view-switch" role="group" aria-label="View mode">
          <button className={settings.viewMode === "real3d" ? "active" : ""} onClick={() => update("viewMode", "real3d")}>Real 3D</button>
          <button className={settings.viewMode === "scenic" ? "active" : ""} onClick={() => update("viewMode", "scenic")}>Scenic</button>
        </div>
        <button className="reset-button" onClick={() => experienceRef.current?.resetCamera()}>Reset view</button>
      </div>

      {panelOpen && (
        <aside className="settings-panel" aria-label="Journey settings">
          <div className="panel-heading">
            <div><span className="eyebrow">MAKE IT YOURS</span><h2>Journey settings</h2></div>
            <button className="close-button" onClick={() => setPanelOpen(false)} aria-label="Close settings">×</button>
          </div>
          <label>Landscape
            <select value={settings.scenery} onChange={(event) => update("scenery", event.target.value as Scenery)}>
              {sceneryOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>
          <label>Weather
            <select value={settings.weather} onChange={(event) => update("weather", event.target.value as Weather)}>
              {weatherOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>
          <label>Time of day
            <select value={settings.timeOfDay} onChange={(event) => update("timeOfDay", event.target.value as TimeOfDay)}>
              {timeOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>
          <p className="panel-note">Drag gently across the window to look around. This mobile-first preview uses a lightweight WebGL scene; detailed scenery, sound, and the full Scenic renderer are next.</p>
        </aside>
      )}
      <div className="interaction-hint">Drag to look around</div>
    </main>
  );
}