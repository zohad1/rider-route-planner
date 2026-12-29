import type { Point } from '@rider/route';
import { type DBSchema, openDB } from 'idb';

export interface Stop {
  id: string;
  text: string;
  phone: string;
  /** Money to collect at the door. */
  cash: number;
  /** Minutes after midnight, if it has to be there by then. */
  until: number | null;
  at: Point | null;
  /** A link that could not be opened. */
  link: string | null;
  state: 'open' | 'done' | 'missed';
}
export interface Day {
  stops: Stop[];
  /** Where the day began, and where the rider is now. */
  home: Point | null;
  from: Point | null;
  /** Does the way end where it began? */
  back: boolean;
  /** Minutes at each door. */
  stay: number;
  /** Metres that were ridden for deliveries that are over. */
  metres: number;
  town: string | null;
}
export interface TownFile {
  id: string;
  file: Uint8Array;
  middle: Point;
  km: number;
}

interface Store extends DBSchema {
  day: { key: string; value: Day };
  towns: { key: string; value: TownFile };
}

const open = () =>
  openDB<Store>('rider-route-planner', 1, {
    upgrade(db) {
      db.createObjectStore('day');
      db.createObjectStore('towns', { keyPath: 'id' });
    },
  });
let database: ReturnType<typeof open> | null = null;
const db = () => {
  database ??= open();
  return database;
};
const TODAY = 'today';

export const getDay = async () => (await db()).get('day', TODAY);
export const saveDay = async (day: Day | null) => {
  if (day) await (await db()).put('day', day, TODAY);
  else await (await db()).delete('day', TODAY);
};
export const getTown = async (id: string) => (await db()).get('towns', id);
export const listTowns = async () => (await db()).getAll('towns');
export const saveTown = async (town: TownFile) => {
  await (await db()).put('towns', town);
};

export const emptyDay = (): Day => ({
  stops: [],
  home: null,
  from: null,
  back: true,
  stay: 4,
  metres: 0,
  town: null,
});
