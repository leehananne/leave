"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { defaultPreferences, letterPicture, type Person, type Picture } from "@/lib/domain";
import { useAuth } from "@/lib/auth";
import { SAMPLE_PEOPLE } from "@/lib/data/fixtures";
import { supabaseBrowser } from "@/lib/supabase/browser";
import { fetchPeople, fromPersonRow, PERSON_COLUMNS, toPersonRow, type PersonInput, type PersonRow } from "@/lib/supabase/people-db";

/**
 * The people someone travels with (D-020), plus their own row, which only holds a picture. Signed in, they're rows in
 * Supabase `people` (RLS: own rows only). In sample-data mode they live in memory until the page reloads.
 */
export type PeopleStatus = "loading" | "ready" | "error";
export type PersonResult = { ok: true; person: Person } | { ok: false; error: string };

interface Ctx {
  me: Person;
  /** Everyone but the person themselves, oldest first. */
  others: Person[];
  status: PeopleStatus;
  /** Goes up when someone changes or is removed: the database then updates the trips they're on. */
  version: number;
  save: (p: PersonInput, id?: string) => Promise<PersonResult>;
  remove: (id: string) => Promise<boolean>;
  saveMyPicture: (picture: Picture) => Promise<boolean>;
  retry: () => void;
}

/** Stands in until the person makes a picture: they have no row before that. */
const ME: Person = { id: "me", isMe: true, ageGroup: "adult", ...defaultPreferences("adult"), picture: letterPicture("stone") };

const PeopleContext = createContext<Ctx>({
  me: ME,
  others: [],
  status: "ready",
  version: 0,
  save: async () => ({ ok: false, error: "Not ready" }),
  remove: async () => false,
  saveMyPicture: async () => false,
  retry: () => {},
});

const SAVE_FAILED = "Couldn't save. Check your connection and try again.";

/** A trip someone's on can't always take the change: migration 0007's limits on the trip's party. */
const saveError = (message: string) =>
  message.includes("trips_lap_infants") ? "A trip they're on would have more babies on laps than adults. Give them a seat, or change that trip first."
  : message.includes("trips_party_size") ? "A trip they're on would have more than 9 people. Change that trip first."
  : SAVE_FAILED;

export function PeopleProvider({ children }: { children: ReactNode }) {
  const { auth } = useAuth();
  const sample = auth.status === "off";
  const userId = auth.status === "in" ? auth.userId : null;
  const [people, setPeople] = useState<Person[]>(sample ? SAMPLE_PEOPLE : []);
  const [status, setStatus] = useState<PeopleStatus>(sample ? "ready" : "loading");
  const [version, setVersion] = useState(0);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (auth.status === "off" || auth.status === "loading") return;
    setPeople([]);
    if (auth.status === "out") return setStatus("ready");
    let cancelled = false;
    setStatus("loading");
    fetchPeople(supabaseBrowser()).then(
      (rows) => {
        if (cancelled) return;
        setPeople(rows);
        setStatus("ready");
      },
      () => !cancelled && setStatus("error"),
    );
    return () => {
      cancelled = true;
    };
  }, [auth.status, userId, attempt]);

  const put = useCallback((person: Person) => setPeople((ps) => (ps.some((p) => p.id === person.id) ? ps.map((p) => (p.id === person.id ? person : p)) : [...ps, person])), []);

  const write = useCallback(async (input: PersonInput, id: string | undefined, isMe: boolean): Promise<PersonResult> => {
    let person: Person;
    if (sample) {
      person = { ...input, name: input.name?.trim() || undefined, id: id ?? `local-${crypto.randomUUID()}`, isMe };
    } else {
      const table = supabaseBrowser().from("people");
      const row = toPersonRow(input);
      const { data, error } = id
        ? await table.update(row).eq("id", id).select(PERSON_COLUMNS).single<PersonRow>()
        : await table.insert({ ...row, is_me: isMe }).select(PERSON_COLUMNS).single<PersonRow>();
      if (error || !data) return { ok: false, error: saveError(error?.message ?? "") };
      person = fromPersonRow(data);
    }
    put(person);
    if (id && !isMe) setVersion((v) => v + 1);
    return { ok: true, person };
  }, [sample, put]);

  const save = useCallback((p: PersonInput, id?: string) => write(p, id, false), [write]);

  const mine = people.find((p) => p.isMe);
  const saveMyPicture = useCallback(async (picture: Picture) => {
    const { id: _, isMe: __, ...rest } = mine ?? ME;
    return (await write({ ...rest, picture }, mine?.id, true)).ok;
  }, [mine, write]);

  const remove = useCallback(async (id: string) => {
    if (!sample) {
      const { error } = await supabaseBrowser().from("people").delete().eq("id", id);
      if (error) return false;
    }
    setPeople((ps) => ps.filter((p) => p.id !== id));
    setVersion((v) => v + 1);
    return true;
  }, [sample]);

  const retry = useCallback(() => setAttempt((a) => a + 1), []);

  const value = useMemo(
    () => ({ me: mine ?? ME, others: people.filter((p) => !p.isMe), status, version, save, remove, saveMyPicture, retry }),
    [mine, people, status, version, save, remove, saveMyPicture, retry],
  );
  return <PeopleContext.Provider value={value}>{children}</PeopleContext.Provider>;
}

export const usePeople = () => useContext(PeopleContext);
