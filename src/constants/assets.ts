export const ANIVORA_ASSETS = {
  officialLogo: '/assets/aistudio/IMG_1248_8b4d7ce5.jpeg',
  officialLogoTransparent: '/assets/anivora-logo-transparent.png',
  heroBackdrop: '/src/assets/images/hero_eclipse_backdrop_1795702144093.jpg',
  profileBannerEclipse: '/src/assets/images/banner_profile_eclipse_1795702144745.jpg',
  avatarRonin: '/src/assets/images/avatar_crimson_ronin_1795702144768.jpg',
  avatarMage: '/src/assets/images/avatar_silver_mage_1795702144883.jpg',
} as const;

export const AVATAR_PRESETS = [
  { id: 'ronin', label: 'Crimson Ronin', url: ANIVORA_ASSETS.avatarRonin },
  { id: 'mage', label: 'Silver Scholar', url: ANIVORA_ASSETS.avatarMage },
];

export const BANNER_PRESETS = [
  { id: 'eclipse', label: 'Crimson Eclipse', url: ANIVORA_ASSETS.profileBannerEclipse },
  { id: 'skyline', label: 'Neo-Kagura Skyline', url: ANIVORA_ASSETS.heroBackdrop },
];
