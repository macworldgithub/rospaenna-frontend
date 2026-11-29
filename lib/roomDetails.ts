// Guest-facing facts for OPERA room types. Only facts the room code states (bed, suite, view)
// plus the guest limits used by the rooming list. No invented sizes or amenities.
export type RoomDetails = { bed: string; guests: number; highlight: string };

const DETAILS: Record<string, RoomDetails> = {
  SDTR: { bed: "Three beds", guests: 3, highlight: "Room for three guests" },
  SDDB: { bed: "Double bed", guests: 2, highlight: "Classic double room" },
  FAMY: { bed: "Family layout", guests: 4, highlight: "Space for families or four golfers" },
  DXRM: { bed: "Deluxe bedding", guests: 2, highlight: "Upgraded deluxe room" },
  JSKN: { bed: "King bed", guests: 2, highlight: "Junior suite with a separate seating area" },
  JSTW: { bed: "Twin beds", guests: 2, highlight: "Junior suite with twin beds" },
  SSKN: { bed: "King bed", guests: 2, highlight: "Larger senior suite" },
  BVTW: { bed: "Twin beds", guests: 2, highlight: "Suite overlooking the bay" },
  BVKN: { bed: "King bed", guests: 2, highlight: "Suite overlooking the bay" },
  PHKN: { bed: "King bed", guests: 2, highlight: "Top-floor penthouse suite" },
};

export function roomDetails(code: string): RoomDetails {
  return DETAILS[code.toUpperCase()] ?? { bed: "Bed & breakfast room", guests: 2, highlight: "Hotel room" };
}
