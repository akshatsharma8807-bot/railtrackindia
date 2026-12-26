import vandeBharatHero from '../assets/images/vande_bharat_hero_1798262273664.jpg';
import rajdhaniThumb from '../assets/images/rajdhani_express_thumb_1798262273919.jpg';
import shatabdiThumb from '../assets/images/shatabdi_express_thumb_1798262273956.jpg';
import superfastThumb from '../assets/images/superfast_express_thumb_1798262274542.jpg';
import mistVandeHero from '../assets/images/railtrack_hero_banner_1797986462519.jpg';

export const TRAIN_HERO_IMAGE = vandeBharatHero;

export function getTrainThumbnail(trainNumber: string, trainType = ''): string {
  switch (trainNumber) {
    case '12002':
      return shatabdiThumb;
    case '12423':
    case '12951':
      return rajdhaniThumb;
    case '12555':
      return superfastThumb;
    case '22436':
      return vandeBharatHero;
    default: {
      const lower = trainType.toLowerCase();
      if (lower.includes('vande')) return vandeBharatHero;
      if (lower.includes('shatabdi')) return shatabdiThumb;
      if (lower.includes('rajdhani') || lower.includes('duronto')) return rajdhaniThumb;
      if (lower.includes('superfast') || lower.includes('sampark')) return superfastThumb;
      return mistVandeHero;
    }
  }
}

export function getTrainHeroBanner(trainNumber: string, trainType = ''): string {
  if (trainNumber === '22436' || trainType.toLowerCase().includes('vande')) {
    return vandeBharatHero;
  }
  if (trainNumber === '12951' || trainNumber === '12423' || trainType.toLowerCase().includes('rajdhani')) {
    return vandeBharatHero;
  }
  return mistVandeHero;
}
