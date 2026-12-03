export type Scenery = "forest" | "ocean" | "mountain" | "countryside" | "snow-village" | "lake";
export type Weather = "clear" | "rain" | "snow" | "fog" | "storm";
export type TimeOfDay = "morning" | "day" | "sunset" | "night";
export type ViewMode = "real3d" | "scenic";

export interface JourneySettings {
  scenery: Scenery;
  weather: Weather;
  timeOfDay: TimeOfDay;
  viewMode: ViewMode;
}