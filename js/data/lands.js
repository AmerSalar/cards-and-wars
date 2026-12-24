// The five landscapes. Each has an icon as well as a colour, for accessibility.
export const LANDS = {
  swamp:  { id: 'swamp',  name: 'Syrup Swamp',    short: 'Swamp',  icon: 'drop',   color: '#e09a3c', dark: '#9a5a1c', light: '#fbe0ac', blurb: 'Slows and weakens enemies' },
  meadow: { id: 'meadow', name: 'Button Meadow',  short: 'Meadow', icon: 'button', color: '#86bf6c', dark: '#4d8041', light: '#dff0c4', blurb: 'Healing and many small creatures' },
  peaks:  { id: 'peaks',  name: 'Teapot Peaks',   short: 'Peaks',  icon: 'teapot', color: '#7fb0d8', dark: '#44709c', light: '#dcedf8', blurb: 'High defence and buildings' },
  woods:  { id: 'woods',  name: 'Moonmoss Woods', short: 'Woods',  icon: 'moon',   color: '#8d7cc9', dark: '#54458f', light: '#ddd6f5', blurb: 'Card draw and tricks' },
  desert: { id: 'desert', name: 'Crumb Desert',   short: 'Desert', icon: 'cactus', color: '#e98766', dark: '#a84b33', light: '#fbdcc6', blurb: 'Fast, high damage' },
};
export const NEUTRAL = { id: 'neutral', name: 'Neutral', short: 'Any', icon: 'spark', color: '#c8a882', dark: '#7d5d3e', light: '#f6e9d2', blurb: 'Fits any deck' };
export const LAND_IDS = Object.keys(LANDS);
export const landOf = (id) => LANDS[id] || NEUTRAL;
