import type { TimelineItemDTO } from '../components/TimelineExplorer';
import type { VaultData } from './vault/types';
import { normalizeRama } from './personMeta';
import { normalizeSearchText } from './text';

export function stripHtml(html: string): string {
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

export function classifyCertainty(relText: string): 'alta' | 'media' | 'hipotesis' {
  const nums = [...relText.matchAll(/(\d{1,3})%/g)].map((m) => parseInt(m[1], 10));
  if (/hip[oó]tesis/i.test(relText)) return 'hipotesis';
  if (nums.length === 0) return 'media';
  const minVal = Math.min(...nums);
  if (minVal >= 90) return 'alta';
  if (minVal >= 75) return 'media';
  return 'hipotesis';
}

export function buildTimelineItemDTOs(vault: VaultData): TimelineItemDTO[] {
  return vault.timeline.map((evt) => {
    const branchSet = new Set<string>();
    for (const pid of evt.peopleIds) {
      const p = vault.personsById[pid];
      if (p) branchSet.add(normalizeRama(p.rama));
    }

    const century: TimelineItemDTO['century'] =
      evt.year === null ? 'otro' : evt.year < 1900 ? 'xix' : evt.year < 2000 ? 'xx' : 'xxi';

    const searchText = normalizeSearchText(
      [
        evt.dateText,
        stripHtml(evt.eventHtml),
        stripHtml(evt.peopleHtml),
        stripHtml(evt.placeHtml),
        stripHtml(evt.sourceHtml),
        evt.reliabilityText,
      ].join(' ')
    );

    return {
      id: evt.id,
      dateText: evt.dateText,
      year: evt.year,
      century,
      certainty: classifyCertainty(evt.reliabilityText),
      branches: [...branchSet],
      searchText,
      eventHtml: evt.eventHtml,
      peopleHtml: evt.peopleHtml,
      placeHtml: evt.placeHtml,
      sourceHtml: evt.sourceHtml,
      reliabilityText: evt.reliabilityText,
    };
  });
}
