// Настройки магазина из content/*.json: маленькие, нужны с первого экрана. Форму проверяет validateContent.
import analyticsJson from '../../../content/analytics.json';
import deliveryJson from '../../../content/delivery.json';
import featuresJson from '../../../content/features.json';
import siteJson from '../../../content/site.json';
import { fillTexts, textVars } from '../../../domain/text';

export const delivery = deliveryJson;
/** Настройки магазина; «{shop}» и «{delivery.…}» в текстах заполнены (название — только `site.json → name`, N113). */
export const site = fillTexts(siteJson, textVars(delivery, siteJson.name));
export const analytics = analyticsJson;
/** Флаги функций (4 значения): чипы подбора прячут вариант с выключенным флагом. */
export const features: Readonly<Record<string, boolean>> = featuresJson;
