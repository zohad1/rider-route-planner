import { isPoint, type Point } from './geo.ts';
import { PLUS_CODE, readPlusCode } from './pluscode.ts';

/** A delivery as it was found in a text. */
export interface Found {
  at: Point | null;
  /** Everything that is not a number of a phone, a price or a link. */
  text: string;
  phone: string;
  /** Money to collect at the door. */
  cash: number;
  /** Minutes after midnight, if it has to be there by then. */
  until: number | null;
  /** A link that has to be opened to know the place. */
  link: string | null;
}

const NUMBER = String.raw`(-?\d{1,3}\.\d{3,})`;
const COMMA = String.raw`(?:\s*,\s*|%2C(?:\+|%20)?)`;
/** Links of map apps. The marked place comes before the middle of the picture. */
const PLACES = [
  new RegExp(`!3d${NUMBER}!4d${NUMBER}`),
  new RegExp(`[?&](?:q|query|destination|daddr|ll|loc)=(?:loc:)?${NUMBER}${COMMA}${NUMBER}`),
  new RegExp(`geo:(?:0,0\\?q=)?${NUMBER}${COMMA}${NUMBER}`),
  new RegExp(`[@/]${NUMBER}${COMMA}${NUMBER}`),
  new RegExp(`(?<![\\d.])${NUMBER}\\s*[, ]\\s*${NUMBER}(?![\\d.])`),
];
const LINK = /(?:https?:\/\/|geo:)\S+/gi;
/** Such a link says nothing about the place until somebody opens it. */
export const SHORT = /https?:\/\/(?:maps\.app\.goo\.gl|goo\.gl\/maps|g\.co)\/\S+/i;
const PHONE = /(?<![\d.,/+])(?:(?:\+|0)\d[\d -]{7,14}\d|\d{3}[ -]?\d{3}[ -]?\d{4})(?![\d.,]\d|\d)/;
/** "Rs 2,450" is looked for first. In "I-8, Rs 900" the 8 has nothing to do with money. */
const AMOUNT = String.raw`(\d+(?:,\d+)*)(?:\.\d\d)?`;
const CASH = [
  new RegExp(
    String.raw`(?:\b(?:rs|pkr|cod|cash|inr|bdt|usd)\b\.?|[₨₹৳$])\s*[:=-]?\s*(?:(?:rs|pkr)\b\.?\s*)?${AMOUNT}(?:\s*\/-)?`,
    'i',
  ),
  new RegExp(String.raw`(?<![\d.,])${AMOUNT}\s*(?:\/-|(?:rs|pkr|rupees)\b\.?)`, 'i'),
];
const UNTIL =
  /\b(?:before|by|until|till|se pehle|tak)\s+(\d{1,2})(?:[:.](\d\d))?\s*(am|pm|baje)?(?![\d,])/i;
/** "[12/30, 10:05] Ali: " in front of a copied message. */
const HEAD =
  /^\s*\[?\d{1,4}[/.-]\d{1,2}(?:[/.-]\d{2,4})?,?\s+\d{1,2}:\d\d[^\]\n]{0,8}(?:\]|\s-)\s*(?:[^:\n]{1,40}:\s)?/;

/** The place that numbers in a link or a text stand for. */
export function numbersIn(text: string): Point | null {
  for (const pattern of PLACES) {
    const [, lat, lon] = pattern.exec(text) ?? [];
    const at = { lat: Number(lat ?? Number.NaN), lon: Number(lon ?? Number.NaN) };
    if (isPoint(at)) return at;
  }
  return null;
}

function placeIn(text: string, near: Point | null): Point | null {
  const at = numbersIn(text);
  if (at) return at;
  const code = PLUS_CODE.exec(decoded(text))?.[1];
  return code ? readPlusCode(code, near) : null;
}
/** In a link a plus is written as %2B. */
const decoded = (text: string) => text.replace(/%2B/gi, '+');

/** Without am or pm, a shop does not mean the night. */
function minutesOf(hour: number, minute: number, half: string): number | null {
  if (hour > 24 || minute > 59) return null;
  const evening = half === 'pm' || (half !== 'am' && hour < 8);
  return ((hour % 12) + (hour >= 12 && half !== 'am' ? 12 : evening ? 12 : 0)) * 60 + minute;
}

function read(text: string, near: Point | null): Found {
  const at = placeIn(text, near);
  let rest = decoded(text)
    .replace(LINK, ' ')
    .replace(PLACES.at(-1) as RegExp, ' ');
  if (at) rest = rest.replace(PLUS_CODE, ' ');
  const take = (pattern: RegExp) => {
    const found = pattern.exec(rest);
    if (found) rest = rest.replace(found[0], ' ');
    return found;
  };
  const cash = take(CASH[0] as RegExp) ?? take(CASH[1] as RegExp);
  const until = take(UNTIL);
  const phone = take(PHONE);
  return {
    at,
    text: rest
      .replace(/[\s,;:|–-]*\n[\s,;:|–-]*/g, ', ')
      .replace(/\s*([,;|])(?:\s*[,;|])+/g, '$1')
      .replace(/\s+/g, ' ')
      .replace(/^[\s,;:|–-]+|[\s,;:|–-]+$/g, ''),
    phone: phone ? phone[0].replace(/[\s-]/g, '') : '',
    cash: Number((cash?.[1] ?? '0').replaceAll(',', '')),
    until: until
      ? minutesOf(Number(until[1]), Number(until[2] ?? 0), (until[3] ?? '').toLowerCase())
      : null,
    link: at ? null : (SHORT.exec(text)?.[0] ?? null),
  };
}

/**
 * Finds deliveries in copied messages or a list. An empty line or a new message begins the next one.
 * If there are several places without a line between them, each place ends a delivery.
 *
 * `near` is any place in the town. Without it, a short Plus Code stays in the text.
 */
export function readChat(text: string, near: Point | null): Found[] {
  const blocks: string[][] = [[]];
  for (const line of text.split(/\r?\n/)) {
    const said = line.replace(HEAD, '');
    if (!line.trim() || said !== line) blocks.push([]);
    if (said.trim()) blocks.at(-1)?.push(said);
  }
  const found: Found[] = [];
  for (const lines of blocks) {
    const marks = (line: string) => Boolean(placeIn(line, near)) || SHORT.test(line);
    const parts: string[][] = [[]];
    if (lines.filter(marks).length > 1) {
      for (const line of lines) {
        parts.at(-1)?.push(line);
        if (marks(line)) parts.push([]);
      }
    } else parts[0] = lines;
    for (const part of parts) if (part.length) found.push(read(part.join('\n'), near));
  }
  return found;
}
