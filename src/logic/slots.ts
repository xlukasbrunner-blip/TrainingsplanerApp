import type { Slot } from '../db/types'

const letter = (i: number) => (i < 26 ? String.fromCharCode(65 + i) : `Z${i - 25}`)

/** Vergibt A1, A2, B1 … neu. Benachbarte Slots mit gleichem Buchstaben bleiben ein Paar. */
export function relabel(slots: Slot[]): Slot[] {
  const result: Slot[] = []
  let groupIndex = -1
  slots.forEach((slot, i) => {
    const linked = i > 0 && slots[i - 1].group === slot.group
    if (!linked) groupIndex++
    const prev = result[i - 1]
    result.push({
      ...slot,
      group: letter(groupIndex),
      groupOrder: linked ? prev.groupOrder + 1 : 1,
      pairRestMode: linked ? prev.pairRestMode : slot.pairRestMode,
    })
  })
  return result
}

export const isLinked = (slots: Slot[], i: number) => i > 0 && slots[i].group === slots[i - 1].group

/** Verbindet einen Slot mit dem darüber oder trennt ihn davon. */
export function toggleLink(slots: Slot[], i: number): Slot[] {
  if (i === 0) return slots
  if (!isLinked(slots, i)) {
    const old = slots[i].group
    return relabel(slots.map((s) => (s.group === old ? { ...s, group: slots[i - 1].group } : s)))
  }
  const old = slots[i].group
  return relabel(slots.map((s, j) => (j >= i && s.group === old ? { ...s, group: 'neu' } : s)))
}

/** Tauscht zwei Übungen. Die Paar-Struktur (A1, A2, B1 …) bleibt an ihrem Platz. */
export function moveSlot(slots: Slot[], i: number, direction: -1 | 1): Slot[] {
  const j = i + direction
  if (j < 0 || j >= slots.length) return slots
  const order = [...slots]
  ;[order[i], order[j]] = [order[j], order[i]]
  return order.map((s, k) => ({
    ...s,
    group: slots[k].group,
    groupOrder: slots[k].groupOrder,
    pairRestMode: slots[k].pairRestMode,
  }))
}

/**
 * Pause nach einem abgehakten Satz in Sekunden, oder undefined für "keine Pause".
 * - Einseitig: nach der ersten Seite immer Pause.
 * - Paar mit "Pause nach dem Durchgang": erst nach der letzten Übung des Durchgangs.
 */
export function restAfterSet(opts: {
  slot: Slot
  slots: Slot[]
  setIndex: number
  isWarmup: boolean
  otherSideOpen: boolean
  plannedSets: (slot: Slot) => number
}): number | undefined {
  const { slot, slots, setIndex, isWarmup, otherSideOpen, plannedSets } = opts
  if (!isWarmup && !otherSideOpen && slot.pairRestMode === 'afterRound') {
    const partnerFollows = slots.some(
      (s) => s.group === slot.group && s.groupOrder > slot.groupOrder && plannedSets(s) > setIndex,
    )
    if (partnerFollows) return undefined
  }
  return slot.restSec > 0 ? slot.restSec : undefined
}
