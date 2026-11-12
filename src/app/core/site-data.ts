// Настройки магазина из content/*.json: маленькие, нужны с первого экрана. Форму проверяет validateContent.
import analyticsJson from '../../../content/analytics.json';
import deliveryJson from '../../../content/delivery.json';
import siteJson from '../../../content/site.json';

export const site = siteJson;
export const delivery = deliveryJson;
export const analytics = analyticsJson;
