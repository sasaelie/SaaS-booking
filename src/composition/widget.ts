import { widgetSource } from '../adapters/share/widget-source';
export function publicWidgetScript(bookingOrigin?: string) {
  return widgetSource(bookingOrigin);
}
