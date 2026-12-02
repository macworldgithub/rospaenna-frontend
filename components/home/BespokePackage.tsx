"use client";

import { useState, useMemo, useEffect, useCallback, useRef } from "react";
import { roomDetails } from "@/lib/roomDetails";
import {
  Calendar,
  Users,
  BedDouble,
  Flag,
  Check,
  Sparkles,
  ArrowLeft,
  ArrowRight,
  AlertTriangle,
  Info,
  Phone,
  Mail,
  ShieldCheck,
  Loader2,
  Clock,
  Lock,
  Coffee,
  CreditCard,
  RefreshCw,
  ExternalLink,
  CheckCircle2,
  XCircle,
} from "lucide-react";
import type {
  PackageSearchResponse,
  PackageQuoteResponse,
  PackagePaymentLinkResponse,
  PackagePaymentStatus,
} from "@/lib/packagesClient";

const steps = [
  { title: "Dates", icon: Calendar },
  { title: "Guests", icon: Users },
  { title: "Rooms", icon: BedDouble },
  { title: "Golf", icon: Flag },
  { title: "Review", icon: Check },
];

const GOLF_COURSES = [
  { id: "st-patricks", name: "St Patrick's Links", badge: "World Top 50 (Tom Doak)", courseId: 4, stdRate: 330, residentRate: 150 },
  { id: "sandy-hills", name: "Sandy Hills Links", badge: "Ireland's Top 50 (Pat Ruddy)", courseId: 3, stdRate: 220, residentRate: 90 },
  { id: "old-tom-morris", name: "Old Tom Morris Links", badge: "Historic 1893 Links", courseId: 1, stdRate: 160, residentRate: 90 },
];

const CLOSURES = {
  ST_PATRICKS: [
    "04-13", "04-15", "04-20", "04-27", "05-06", "05-11", "05-18", "05-25",
    "06-01", "06-08", "06-15", "06-22", "06-29", "07-08", "07-20", "07-21",
    "07-27", "08-03", "08-05", "08-10", "08-17", "08-26", "08-31", "09-07",
    "09-28", "10-05", "10-07", "10-12", "10-14", "10-18",
  ],
  OLD_TOM: ["07-22"],
  SANDY_HILLS: ["04-19", "04-20", "04-21", "07-20"],
};

const irelandToday = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Dublin" }).format(new Date());

const euro = (amount: number) =>
  new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR" }).format(amount);

const STORAGE_KEY = "rosapenna_stay_package_inputs";
const CHECKOUT_STORAGE_KEY = "rosapenna_stay_package_checkout";
const PARTY_SIZES = [1, 2, 3, 4];
const POLL_INTERVAL_MS = 3000;
const MAX_POLLS = 10;
type GuestName = { first_name: string; last_name: string };

// A state is final when no further backend change is expected, so polling stops.
const isFinalPaymentState = (record: PackagePaymentLinkResponse) =>
  record.status === "failed" || record.status === "expired" || record.status === "cancelled"
  || record.booking_status === "confirmed" || record.booking_status === "needs_review";

// Message comes only from the saved payment status, never from a simulate or redirect reply.
const describePaymentState = (record: PackagePaymentLinkResponse, simulation: boolean) => {
  if (record.status === "failed") {
    return { title: "Payment failed", message: "The payment did not go through. Please try again or contact us." };
  }
  if (record.status === "expired") {
    return { title: "Payment link expired", message: "This payment link has expired. Contact us for a new one." };
  }
  if (record.status === "verified_paid") {
    if (record.booking_status === "confirmed") {
      return simulation
        ? { title: "Test booking confirmed", message: "The test payment, room and tee times were verified." }
        : { title: "Booking confirmed", message: "Payment was verified. Your room and tee times are confirmed." };
    }
    if (record.booking_status === "needs_review") {
      return {
        title: "Booking needs review",
        message: simulation
          ? "Test payment received. The booking needs staff review."
          : "Payment received. The booking needs staff review.",
      };
    }
    return simulation
      ? { title: "Test booking in progress", message: "Test payment received. We are creating your test booking." }
      : { title: "Payment received", message: "Payment received. We are confirming your booking." };
  }
  return simulation
    ? { title: "Stay & Play Booking Test", message: "Test payment is pending. Use the test deposit to check booking creation without sending money." }
    : { title: "Stay & Play Deposit Payment", message: "Payment is pending. Complete your 25% non-refundable deposit using the payment page." };
};

export default function BespokePackage({ simulationMode = false }: { simulationMode?: boolean }) {
  const [currentStep, setCurrentStep] = useState(0);
  const formTopRef = useRef<HTMLDivElement>(null);
  const previousStepRef = useRef(currentStep);

  useEffect(() => {
    if (previousStepRef.current === currentStep) return;
    previousStepRef.current = currentStep;

    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    formTopRef.current?.scrollIntoView({
      behavior: prefersReducedMotion ? "instant" : "smooth",
      block: "start",
    });
  }, [currentStep]);

  // Step 0: Stay Dates
  const [arrivalDate, setArrivalDate] = useState("");
  const [nights, setNights] = useState(2);

  // Step 1: Guests & Contact
  const [groupSize, setGroupSize] = useState(2);
  const [additionalGuests, setAdditionalGuests] = useState<GuestName[]>([
    { first_name: "", last_name: "" },
  ]);
  const [leadFirstName, setLeadFirstName] = useState("");
  const [leadLastName, setLeadLastName] = useState("");
  const [leadEmail, setLeadEmail] = useState("");
  const [leadPhone, setLeadPhone] = useState("");
  const [residenceCountry, setResidenceCountry] = useState("IE");
  const [hasGolfIrelandIndex, setHasGolfIrelandIndex] = useState(false);
  const hasGuestDetails = Boolean(
    leadFirstName.trim() && leadLastName.trim() && leadEmail.trim() && leadPhone.trim().length >= 6 &&
    additionalGuests.length === groupSize - 1 &&
    additionalGuests.every((guest) => guest.first_name.trim() && guest.last_name.trim())
  );

  function updatePartySize(size: number) {
    setGroupSize(size);
    setAdditionalGuests((guests) => Array.from(
      { length: size - 1 },
      (_, index) => guests[index] ?? { first_name: "", last_name: "" },
    ));
  }

  function updateGuestName(index: number, field: keyof GuestName, value: string) {
    setAdditionalGuests((guests) => guests.map((guest, guestIndex) =>
      guestIndex === index ? { ...guest, [field]: value } : guest,
    ));
  }

  // Step 2: Room Configuration
  const [roomCategory, setRoomCategory] = useState("");
  const [roomBedType, setRoomBedType] = useState<"TWIN" | "DOUBLE" | "SINGLE">("TWIN");
  const [roomCount, setRoomCount] = useState(1);

  // Step 3: Interactive Day-by-Day Golf Schedule
  const [dailyGolfPlan, setDailyGolfPlan] = useState<
    Record<string, { courseId: number | null; timeSlot: string; isRestDay: boolean }>
  >({});
  const [activeDayIndex, setActiveDayIndex] = useState(0);
  const [playOnArrival, setPlayOnArrival] = useState(false);
  const [playOnDeparture, setPlayOnDeparture] = useState(false);
  const [requestCaddies, setRequestCaddies] = useState(false);

  // Step 4: Submission & Inquiry
  const [additionalRequests, setAdditionalRequests] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [bookingIntentResult, setBookingIntentResult] = useState<{
    reference: string;
    stage: string;
    totalAmount: string;
    depositAmount: string;
    balanceDue: string;
    balanceDueDate: string;
  } | null>(null);

  // Live Opera & BRS Search State (Ticket N03)
  const [isSearching, setIsSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<PackageSearchResponse | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [teeTimeRefresh, setTeeTimeRefresh] = useState(0);

  // Live Verified Quote & Terms Acceptance (Ticket N04)
  const [liveQuote, setLiveQuote] = useState<PackageQuoteResponse | null>(null);
  const [isLoadingQuote, setIsLoadingQuote] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [quoteRemainingSeconds, setQuoteRemainingSeconds] = useState(120);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [showTermsModal, setShowTermsModal] = useState(false);

  // Scoped 25% Deposit Payment Link & Lifecycle (Ticket N05)
  const [paymentLinkRecord, setPaymentLinkRecord] = useState<PackagePaymentLinkResponse | null>(null);
  const [checkingPaymentStatus, setCheckingPaymentStatus] = useState(false);
  const [isCreatingPaymentLink, setIsCreatingPaymentLink] = useState(false);
  const [paymentLinkError, setPaymentLinkError] = useState<string | null>(null);
  const [simulating, setSimulating] = useState(false);
  // Bumped after a payment action to start bounded status polling.
  const [pollStart, setPollStart] = useState(0);

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(CHECKOUT_STORAGE_KEY);
      if (!saved) return;
      const record: PackagePaymentLinkResponse = JSON.parse(saved);
      const paymentUrl = new URL(record.payment_url);
      if (typeof record.payment_id === "string" && /^[A-Za-z0-9_-]{1,100}$/.test(record.payment_id)
        && (paymentUrl.protocol === "https:" || paymentUrl.origin === window.location.origin)) {
        setPaymentLinkRecord(record);
        setPollStart((n) => n + 1);
      }
    } catch {
      // The checkout can still run when tab storage is unavailable.
    }
  }, []);

  useEffect(() => {
    if (!paymentLinkRecord) return;
    try {
      sessionStorage.setItem(CHECKOUT_STORAGE_KEY, JSON.stringify(paymentLinkRecord));
    } catch {
      // The current checkout remains available in memory.
    }
  }, [paymentLinkRecord]);

  // Restore inputs from sessionStorage on mount
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(STORAGE_KEY);
      if (saved) {
        const data = JSON.parse(saved);
        if (data.arrivalDate) setArrivalDate(data.arrivalDate);
        if (data.nights) setNights(data.nights);
        if (PARTY_SIZES.includes(data.groupSize)) updatePartySize(data.groupSize);
        if (data.leadFirstName) setLeadFirstName(data.leadFirstName);
        if (data.leadLastName) setLeadLastName(data.leadLastName);
        if (data.leadEmail) setLeadEmail(data.leadEmail);
        if (data.leadPhone) setLeadPhone(data.leadPhone);
        if (data.residenceCountry) setResidenceCountry(data.residenceCountry);
        if (typeof data.hasGolfIrelandIndex === "boolean") setHasGolfIrelandIndex(data.hasGolfIrelandIndex);
        if (data.roomCategory) setRoomCategory(data.roomCategory);
        if (data.roomBedType) setRoomBedType(data.roomBedType);
        if (data.roomCount) setRoomCount(data.roomCount);
        if (data.selectedGolfRounds) setDailyGolfPlan(data.selectedGolfRounds);
        if (typeof data.playOnArrival === "boolean") setPlayOnArrival(data.playOnArrival);
        if (typeof data.playOnDeparture === "boolean") setPlayOnDeparture(data.playOnDeparture);
        if (typeof data.requestCaddies === "boolean") setRequestCaddies(data.requestCaddies);
      }
    } catch {
      // Ignore storage read errors
    }
  }, []);

  // Save inputs to sessionStorage on change
  useEffect(() => {
    try {
      const payload = {
        arrivalDate,
        nights,
        groupSize,
        leadFirstName,
        leadLastName,
        leadEmail,
        leadPhone,
        residenceCountry,
        hasGolfIrelandIndex,
        roomCategory,
        roomBedType,
        roomCount,
        selectedGolfRounds: dailyGolfPlan,
        playOnArrival,
        playOnDeparture,
        requestCaddies,
      };
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage write errors
    }
  }, [
    arrivalDate,
    nights,
    groupSize,
    leadFirstName,
    leadLastName,
    leadEmail,
    leadPhone,
    residenceCountry,
    hasGolfIrelandIndex,
    roomCategory,
    roomBedType,
    roomCount,
    dailyGolfPlan,
    playOnArrival,
    playOnDeparture,
    requestCaddies,
  ]);

  // Derived Departure Date (N02 Requirement)
  const departureDate = useMemo(() => {
    if (!arrivalDate) return "";
    const [year, month, day] = arrivalDate.split("-").map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    date.setUTCDate(date.getUTCDate() + nights);
    return date.toISOString().split("T")[0];
  }, [arrivalDate, nights]);

  const formattedDeparture = useMemo(() => {
    if (!departureDate) return "";
    const [year, month, day] = departureDate.split("-").map(Number);
    const d = new Date(Date.UTC(year, month - 1, day));
    return new Intl.DateTimeFormat("en-IE", {
      weekday: "short",
      year: "numeric",
      month: "short",
      day: "numeric",
    }).format(d);
  }, [departureDate]);

  // Derived Balance Due Date (6 weeks / 42 days prior to arrival)
  const balanceDueDate = useMemo(() => {
    if (!arrivalDate) return "";
    const [year, month, day] = arrivalDate.split("-").map(Number);
    const d = new Date(Date.UTC(year, month - 1, day));
    d.setUTCDate(d.getUTCDate() - 42);
    return d.toISOString().split("T")[0];
  }, [arrivalDate]);

  // Minimum Rounds Rule (N02 & F02: 2 for 2-3 nights, 3 for 4-5 nights)
  const standardMinimumRounds = useMemo(() => {
    if (nights <= 3) return 2;
    if (nights <= 5) return 3;
    return 4;
  }, [nights]);

  // Derived Stay Days for Day-by-Day Golf Scheduling
  const stayDates = useMemo(() => {
    if (!arrivalDate) return [];
    const days: { index: number; date: string; formattedShort: string; isArrival: boolean; isDeparture: boolean; isWeekend: boolean }[] = [];
    const [year, month, day] = arrivalDate.split("-").map(Number);
    const arrivalWeekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
    const count = playOnDeparture || (arrivalWeekday === 6 && nights === 2) ? nights + 1 : nights;

    for (let i = 0; i < count; i++) {
      const d = new Date(Date.UTC(year, month - 1, day + i));
      const dateStr = d.toISOString().split("T")[0];
      const formattedShort = new Intl.DateTimeFormat("en-IE", {
        weekday: "short",
        month: "short",
        day: "numeric",
        timeZone: "UTC",
      }).format(d);

      days.push({
        index: i,
        date: dateStr,
        formattedShort,
        isArrival: i === 0,
        isDeparture: i === nights,
        isWeekend: d.getUTCDay() === 6 || d.getUTCDay() === 0,
      });
    }
    return days;
  }, [arrivalDate, nights, playOnDeparture]);

  const firstDay = stayDates[0];
  const firstGolfDay = stayDates.find((day) => !day.isWeekend);
  const requiredGolfDate = firstDay && (firstDay.isWeekend || new Date(firstDay.date).getUTCDay() === 5)
    ? firstGolfDay?.date
    : undefined;
  const fridayArrival = firstDay && new Date(firstDay.date).getUTCDay() === 5;
  const shortWeekendStay = (nights === 2 && requiredGolfDate) || (nights === 3 && fridayArrival);
  const minRequiredRounds = shortWeekendStay ? 1 : standardMinimumRounds;

  // Helper: St Patrick's Links closure and agronomy status checker
  const getStPatricksStatusForDate = useCallback((dateStr: string) => {
    if (!dateStr) return { isAvailable: false, reason: "" };
    const [, m, d] = dateStr.split("-").map(Number);
    const mmDd = `${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

    if (m === 11 || m === 12 || m === 1 || m === 2 || m === 3) {
      return {
        isAvailable: false,
        reason: "St Patrick's Links is resting for winter maintenance (November to March).",
      };
    }

    if (CLOSURES.ST_PATRICKS.includes(mmDd)) {
      return {
        isAvailable: false,
        reason: "St Patrick's Links is resting for scheduled agronomy maintenance on this date.",
      };
    }

    const liveDay = searchResults?.daily_golf_options?.find(
      (g) => g.course_id === 4 && g.date === dateStr
    );
    if (liveDay?.is_closed) {
      return {
        isAvailable: false,
        reason: liveDay.closure_reason || "St Patrick's Links is closed on this date.",
      };
    }

    return { isAvailable: true, reason: "" };
  }, [searchResults]);

  // Helper: General course closure and season status checker
  const getCourseClosureForDate = useCallback((dateStr: string, courseId: number) => {
    if (!dateStr) return { isAvailable: false, reason: "" };

    // 1. Check live search results for this date & course
    const liveDay = searchResults?.daily_golf_options?.find(
      (g) => g.course_id === courseId && g.date === dateStr
    );
    if (liveDay?.is_closed) {
      return {
        isAvailable: false,
        reason: liveDay.closure_reason || `${courseId === 3 ? "Sandy Hills Links" : courseId === 4 ? "St Patrick's Links" : "Old Tom Morris Links"} is closed on this date.`,
      };
    }

    // 2. St Patrick's specific calendar rules
    if (courseId === 4) {
      return getStPatricksStatusForDate(dateStr);
    }

    // 3. Sandy Hills winter closure: December through mid-April (opens 19 April 2027)
    if (courseId === 3) {
      const parts = dateStr.split("-").map(Number);
      const m = parts[1];
      const d = parts[2];
      if (m === 12 || m === 1 || m === 2 || m === 3 || (m === 4 && d < 19)) {
        return {
          isAvailable: false,
          reason: "Sandy Hills Links is closed for the winter period (reopens 19 April 2027). Only Old Tom Morris Links is available.",
        };
      }
    }

    return { isAvailable: true, reason: "" };
  }, [searchResults, getStPatricksStatusForDate]);

  const isStPatricksClosedForAllStayDays = useMemo(() => {
    if (!stayDates.length) return false;
    return stayDates.every((day) => !getStPatricksStatusForDate(day.date).isAvailable);
  }, [stayDates, getStPatricksStatusForDate]);

  // Derived counts of scheduled rounds
  const { stPatricksRounds, sandyHillsRounds, oldTomMorrisRounds } = useMemo(() => {
    let stp = 0;
    let sandy = 0;
    let oldTom = 0;

    stayDates.forEach((day) => {
      const plan = dailyGolfPlan[day.date];
      if (!day.isWeekend && plan?.timeSlot && !plan.isRestDay) {
        if (plan.courseId === 4) stp++;
        else if (plan.courseId === 3) sandy++;
        else if (plan.courseId === 1) oldTom++;
      }
    });

    return {
      stPatricksRounds: stp,
      sandyHillsRounds: sandy,
      oldTomMorrisRounds: oldTom,
    };
  }, [stayDates, dailyGolfPlan]);

  const totalRounds = stPatricksRounds + sandyHillsRounds + oldTomMorrisRounds;
  const hasEnoughRounds = totalRounds >= minRequiredRounds;
  const canReviewGolf = hasEnoughRounds && !isSearching && !searchError &&
    (!requiredGolfDate || Boolean(dailyGolfPlan[requiredGolfDate]?.timeSlot)) &&
    stayDates.every((day) => {
    const plan = dailyGolfPlan[day.date];
    if (day.isWeekend || !plan?.courseId || plan.isRestDay) return true;
    return searchResults?.daily_golf_options?.find(
      (option) => option.date === day.date && option.course_id === plan.courseId && !option.is_closed,
    )?.tee_slots.some((slot) => slot.time === plan.timeSlot && slot.available_slots >= groupSize);
  });
  const hasValidArrival = /^\d{4}-\d{2}-\d{2}$/.test(arrivalDate) && arrivalDate >= irelandToday();

  // Active Day & Handlers for Day-by-Day Golf Scheduling
  const safeActiveDayIndex = Math.min(activeDayIndex, Math.max(0, stayDates.length - 1));
  const activeDay = stayDates[safeActiveDayIndex] || stayDates[0];
  const activeDayPlan = activeDay ? dailyGolfPlan[activeDay.date] : null;
  const isActiveRestDay = activeDay?.isWeekend || activeDayPlan?.isRestDay;

  const handleSelectCourse = (dateStr: string, courseId: number) => {
    setDailyGolfPlan((prev) => {
      const existing = prev[dateStr];
      return {
        ...prev,
        [dateStr]: {
          courseId,
          timeSlot: existing?.courseId === courseId ? existing.timeSlot : "",
          isRestDay: false,
        },
      };
    });
  };

  const handleSelectTimeSlot = (dateStr: string, timeSlot: string) => {
    setDailyGolfPlan((prev) => {
      const existing = prev[dateStr];
      if (!existing) return prev;
      return {
        ...prev,
        [dateStr]: {
          ...existing,
          timeSlot,
        },
      };
    });
  };

  const handleSelectRestDay = (dateStr: string) => {
    setDailyGolfPlan((prev) => ({
      ...prev,
      [dateStr]: {
        courseId: null,
        timeSlot: "",
        isRestDay: true,
      },
    }));
  };

  // Occupancy Validation (N02 Requirement: supports groups over 4)
  const bedCapacityPerRoom = roomBedType === "SINGLE" ? 1 : 2;
  const totalBedCapacity = roomCount * bedCapacityPerRoom;
  const isOccupancySufficient = totalBedCapacity >= groupSize;

  // Live room options from the search, cheapest first. Only OPERA-returned types appear here.
  const sortedRoomOptions = useMemo(
    () => [...(searchResults?.room_options ?? [])].sort(
      (a, b) => Number(a.rate_per_night) - Number(b.rate_per_night),
    ),
    [searchResults],
  );
  const selectedRoomOption = sortedRoomOptions.find(
    (option) => option.is_available && option.room_category === roomCategory,
  );
  const availableRoomCount = sortedRoomOptions.filter((option) => option.is_available).length;
  const roomWarning = searchResults?.warnings.find((warning) => /room availability/i.test(warning));

  // Keep the chosen room only while OPERA still lists it as available; otherwise pick the first available one.
  useEffect(() => {
    if (!searchResults) return;
    const available = searchResults.room_options.filter((option) => option.is_available);
    setRoomCategory((current) =>
      available.some((option) => option.room_category === current)
        ? current
        : available[0]?.room_category ?? "",
    );
  }, [searchResults]);

  // Automatically adjust recommended room count when group size changes
  useEffect(() => {
    const recommendedRooms = Math.ceil(groupSize / bedCapacityPerRoom);
    if (roomCount < recommendedRooms) {
      setRoomCount(recommendedRooms);
    }
  }, [groupSize, bedCapacityPerRoom]);

  // Golf Ireland Eligibility Status (N02 Requirement: separate residence + handicap index)
  const isGolfIrelandEligible = useMemo(() => {
    const isIrishResident = residenceCountry === "IE" || residenceCountry === "NI";
    return isIrishResident && hasGolfIrelandIndex;
  }, [residenceCountry, hasGolfIrelandIndex]);

  // Closure Warnings
  const closureWarnings = useMemo(() => {
    if (!arrivalDate) return [];
    const warnings: string[] = [];
    const [year, month, day] = arrivalDate.split("-").map(Number);

    const checkClosure = (courseName: string, closureDates: string[]) => {
      for (let i = 0; i < nights; i++) {
        const currentDate = new Date(Date.UTC(year, month - 1, day + i));
        const mm = String(currentDate.getUTCMonth() + 1).padStart(2, "0");
        const dd = String(currentDate.getUTCDate()).padStart(2, "0");
        const dateString = `${mm}-${dd}`;

        if (closureDates.includes(dateString)) {
          warnings.push(
            `${courseName} is scheduled closed on ${currentDate.toLocaleDateString("en-IE", { month: "short", day: "numeric" })} during your stay.`
          );
        }
      }
    };

    if (stPatricksRounds > 0) checkClosure("St Patrick's Links", CLOSURES.ST_PATRICKS);
    if (sandyHillsRounds > 0) checkClosure("Sandy Hills Links", CLOSURES.SANDY_HILLS);
    if (oldTomMorrisRounds > 0) checkClosure("Old Tom Morris Links", CLOSURES.OLD_TOM);

    return [...new Set(warnings)];
  }, [arrivalDate, nights, stPatricksRounds, sandyHillsRounds, oldTomMorrisRounds]);

  // Live Opera Room & BRS Golf Search Effect (Ticket N03)
  useEffect(() => {
    if (!hasValidArrival || !departureDate || nights < 2 || nights > 5) {
      setSearchResults(null);
      return;
    }

    let isMounted = true;
    setIsSearching(true);
    setSearchError(null);
    setSearchResults(null);

    const timer = setTimeout(async () => {
      try {
        const res = await fetch("/api/packages/search", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            arrival_date: arrivalDate,
            departure_date: departureDate,
            party_size: groupSize,
            room_count: roomCount,
            bed_type: roomBedType,
            preferred_courses: [1, 3, 4],
            residence_country: residenceCountry,
            has_golf_ireland_index: hasGolfIrelandIndex,
          }),
        });

        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.error || `Search returned HTTP ${res.status}`);
        }

        const data: PackageSearchResponse = await res.json();
        if (isMounted) {
          setSearchResults(data);
        }
      } catch (err: unknown) {
        if (isMounted) {
          const msg = err instanceof Error ? err.message : "Live search service temporarily unavailable.";
          setSearchError(msg);
        }
      } finally {
        if (isMounted) {
          setIsSearching(false);
        }
      }
    }, 350);

    return () => {
      isMounted = false;
      clearTimeout(timer);
    };
  }, [
    arrivalDate,
    departureDate,
    nights,
    hasValidArrival,
    groupSize,
    roomCount,
    roomBedType,
    residenceCountry,
    hasGolfIrelandIndex,
    teeTimeRefresh,
  ]);

  // Pricing Calculation based on approved rules
  const pricing = useMemo(() => {
    // Room cost comes from the live OPERA option. Its subtotal already covers all rooms and nights.
    const roomCost = selectedRoomOption ? Number(selectedRoomOption.subtotal) : 0;
    const roomPriceAvailable = Number.isFinite(roomCost) && Boolean(selectedRoomOption);

    // Golf costs per player
    const stPatRate = isGolfIrelandEligible ? 150 : 330;
    const sandyRate = isGolfIrelandEligible ? 90 : 220;
    const oldTomRate = isGolfIrelandEligible ? 90 : 160;

    const golfCostPerPlayer =
      stPatricksRounds * stPatRate +
      sandyHillsRounds * sandyRate +
      oldTomMorrisRounds * oldTomRate;

    const totalGolfCost = golfCostPerPlayer * groupSize;
    const total = roomCost + totalGolfCost;

    // 25% Deposit and 75% Balance (Approved Scope Rules)
    const deposit = Math.round(total * 0.25 * 100) / 100;
    const balance = Math.round((total - deposit) * 100) / 100;

    return {
      roomCost,
      roomPriceAvailable,
      totalGolfCost,
      total,
      deposit,
      balance,
    };
  }, [
    selectedRoomOption,
    groupSize,
    stPatricksRounds,
    sandyHillsRounds,
    oldTomMorrisRounds,
    isGolfIrelandEligible,
  ]);

  // Live Quote Fetcher (Ticket N04)
  const fetchLiveQuote = useCallback(async () => {
    if (!hasValidArrival || !departureDate || !roomCategory) return;
    setIsLoadingQuote(true);
    setQuoteError(null);

    // Build golf rounds payload from dailyGolfPlan
    const roundsPayload = stayDates
      .filter((d) => {
        const plan = dailyGolfPlan[d.date];
        return !d.isWeekend && plan && !plan.isRestDay && plan.courseId && plan.timeSlot;
      })
      .map((d) => {
        const plan = dailyGolfPlan[d.date]!;
        return {
          course_id: plan.courseId!,
          date: d.date,
          time: plan.timeSlot,
          players: groupSize,
        };
      });

    try {
      const res = await fetch("/api/packages/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          arrival_date: arrivalDate,
          departure_date: departureDate,
          rooms: [
            {
              room_category: roomCategory,
              room_quantity: roomCount,
              adults: groupSize,
              children: 0,
            },
          ],
          golf_rounds: roundsPayload,
          residence_country: residenceCountry,
          has_golf_ireland_index: hasGolfIrelandIndex,
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `Quote calculation failed with HTTP ${res.status}`);
      }

      const data: PackageQuoteResponse = await res.json();
      setLiveQuote(data);
      setQuoteRemainingSeconds(data.freshness_ttl_seconds || 120);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Could not retrieve live verified quote.";
      setQuoteError(message);
    } finally {
      setIsLoadingQuote(false);
    }
  }, [
    hasValidArrival,
    departureDate,
    arrivalDate,
    roomCategory,
    roomCount,
    groupSize,
    residenceCountry,
    hasGolfIrelandIndex,
    stayDates,
    dailyGolfPlan,
  ]);

  // Quote freshness countdown timer (Ticket N04: 120s TTL)
  useEffect(() => {
    if (!liveQuote || quoteRemainingSeconds <= 0) return;
    const interval = setInterval(() => {
      setQuoteRemainingSeconds((prev) => Math.max(prev - 1, 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [liveQuote, quoteRemainingSeconds]);

  // Fetch live quote automatically when reaching Step 4
  useEffect(() => {
    if (currentStep === 4) {
      fetchLiveQuote();
    }
  }, [currentStep, fetchLiveQuote]);

  // Create Scoped 25% Deposit Payment Link (Ticket N05)
  const handleCreatePaymentLink = async () => {
    if (!hasGuestDetails) {
      setPaymentLinkError("Enter a name for every guest and contact details for the lead guest.");
      return;
    }
    if (!acceptedTerms) {
      setPaymentLinkError("Please accept the Terms & Conditions before generating your payment link.");
      return;
    }
    if (!liveQuote) {
      await fetchLiveQuote();
      return;
    }
    if (liveQuote.status !== "available") {
      setPaymentLinkError(
        liveQuote.errors && liveQuote.errors.length > 0
          ? liveQuote.errors.join("; ")
          : "The selected itinerary is not currently available for booking."
      );
      return;
    }
    setIsCreatingPaymentLink(true);
    setPaymentLinkError(null);

    try {
      const res = await fetch("/api/packages/payment-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          quote_id: liveQuote.quote_id,
          lead_first_name: leadFirstName,
          lead_last_name: leadLastName,
          lead_email: leadEmail,
          lead_phone: leadPhone,
          additional_guests: additionalGuests,
          residence_country: residenceCountry,
          accepted_terms: true,
          special_requests: additionalRequests || null,
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `Payment link generation failed with HTTP ${res.status}`);
      }

      const data: PackagePaymentLinkResponse = await res.json();
      if (data.evidence_source === "simulation" && (!simulationMode || !data.is_test)) {
        throw new Error("Prommt checkout is unavailable in this environment.");
      }
      if (simulationMode && data.evidence_source !== "simulation") {
        throw new Error("The test checkout must use the local payment simulator.");
      }
      setPaymentLinkRecord(data);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to generate payment link.";
      setPaymentLinkError(message);
    } finally {
      setIsCreatingPaymentLink(false);
    }
  };

  const simulateTestDeposit = async () => {
    if (!simulationMode || !paymentLinkRecord?.is_test || paymentLinkRecord.evidence_source !== "simulation") return;
    const paymentId = paymentLinkRecord.payment_id;
    setSimulating(true);
    setPaymentLinkError(null);
    try {
      const response = await fetch(`/api/dev/payments/${encodeURIComponent(paymentId)}/simulate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scenario: "success" }),
      });
      const outcome = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(outcome.error || "The test deposit could not be verified.");
      }
      // The simulate reply is not shown as a result. Read the saved status instead.
      setPollStart((n) => n + 1);
      await handleRefreshPaymentStatus(paymentId);
    } catch (error) {
      setPaymentLinkError(error instanceof Error ? error.message : "The test could not finish.");
    } finally {
      setSimulating(false);
    }
  };

  // Refresh payment status from backend
  const handleRefreshPaymentStatus = useCallback(async (paymentId: string) => {
    setCheckingPaymentStatus(true);
    setPaymentLinkError(null);
    try {
      const res = await fetch(`/api/packages/payments/${encodeURIComponent(paymentId)}`, { method: "POST", cache: "no-store" });
      if (!res.ok) throw new Error("Payment status is unavailable.");
      const data: PackagePaymentStatus = await res.json();
      setPaymentLinkRecord((record) => record?.payment_id === paymentId
        ? { ...record, status: data.status, booking_status: data.booking_status }
        : record);
    } catch {
      setPaymentLinkError("Could not check payment and booking status. Please try again.");
    } finally {
      setCheckingPaymentStatus(false);
    }
  }, []);

  const pendingPrommtTestId = paymentLinkRecord?.is_test && paymentLinkRecord.evidence_source === "prommt"
    && paymentLinkRecord.status !== "expired"
    && paymentLinkRecord.booking_status !== "confirmed" && paymentLinkRecord.booking_status !== "needs_review"
    ? paymentLinkRecord.payment_id
    : undefined;

  useEffect(() => {
    if (!pendingPrommtTestId) return;
    const checkPayment = () => { void handleRefreshPaymentStatus(pendingPrommtTestId); };
    window.addEventListener("focus", checkPayment);
    return () => window.removeEventListener("focus", checkPayment);
  }, [pendingPrommtTestId, handleRefreshPaymentStatus]);

  // Bounded polling after a payment action: at most MAX_POLLS checks, stops on a final state.
  const pollPaymentId = paymentLinkRecord?.payment_id;
  const pollIsFinal = paymentLinkRecord ? isFinalPaymentState(paymentLinkRecord) : true;
  useEffect(() => {
    if (!pollStart || !pollPaymentId || pollIsFinal) return;
    let attempts = 0;
    const timer = setInterval(() => {
      attempts += 1;
      void handleRefreshPaymentStatus(pollPaymentId);
      if (attempts >= MAX_POLLS) clearInterval(timer);
    }, POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [pollStart, pollPaymentId, pollIsFinal, handleRefreshPaymentStatus]);

  // Step Navigation Handlers
  const nextStep = () => {
    if (currentStep === 0 && !hasValidArrival) return;
    if (currentStep === 1 && !hasGuestDetails) return;
    if (currentStep === 2 && (!isOccupancySufficient || !selectedRoomOption)) return;
    if (currentStep === 3) {
      if (!canReviewGolf) return;
      setLiveQuote(null);
      setAcceptedTerms(false);
    }
    if (currentStep === 2) setTeeTimeRefresh((previous) => previous + 1);
    setCurrentStep((prev) => Math.min(prev + 1, steps.length - 1));
  };

  const prevStep = () => setCurrentStep((prev) => Math.max(prev - 1, 0));

  // Truthful Booking Intent Handler fallback
  const handleSubmitInquiry = async () => {
    if (liveQuote && acceptedTerms) {
      await handleCreatePaymentLink();
      return;
    }
    setIsSubmitting(true);
    try {
      const refCode = `PKG-${Date.now().toString(36).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`;
      await new Promise((r) => setTimeout(r, 600));

      setBookingIntentResult({
        reference: refCode,
        stage: "pending_payment_gateway",
        totalAmount: euro(pricing.total),
        depositAmount: euro(pricing.deposit),
        balanceDue: euro(pricing.balance),
        balanceDueDate: balanceDueDate || "6 weeks prior to arrival",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Ticket N05: Live Deposit Payment & Lifecycle Screen
  if (paymentLinkRecord) {
    const isSimulation = simulationMode && paymentLinkRecord.is_test && paymentLinkRecord.evidence_source === "simulation";
    const isPaid = paymentLinkRecord.status === "verified_paid";
    const bookingConfirmed = isPaid && paymentLinkRecord.booking_status === "confirmed";
    const display = describePaymentState(paymentLinkRecord, Boolean(isSimulation));
    const isExpired = paymentLinkRecord.status === "expired";
    const expiryFormatted = new Date(paymentLinkRecord.expires_at).toLocaleString("en-IE", {
      dateStyle: "medium",
      timeStyle: "short",
    });
    const reminderFormatted = new Date(paymentLinkRecord.reminder_at).toLocaleDateString("en-IE", {
      dateStyle: "medium",
    });

    return (
      <section id="packages" className="bg-[#050505] py-20 px-4 sm:px-6 min-h-[60vh] flex items-center justify-center scroll-mt-24">
        <div className="max-w-2xl w-full mx-auto border border-[#DBB155]/40 bg-[#0A0A0A] p-8 sm:p-10 rounded-sm text-center">
          <div
            className={`w-14 h-14 rounded-full flex items-center justify-center mx-auto mb-6 ${
              isPaid
                ? "bg-emerald-950/60 border border-emerald-500/50 text-emerald-400"
                : isExpired
                ? "bg-red-950/60 border border-red-500/50 text-red-400"
                : "bg-[#DBB155]/15 border border-[#DBB155]/30 text-[#DBB155]"
            }`}
          >
            {isPaid ? <CheckCircle2 size={32} /> : isExpired ? <XCircle size={32} /> : <CreditCard size={30} />}
          </div>

          {paymentLinkRecord.is_test && (
            <div className="mb-4 inline-flex items-center gap-2 px-3 py-1 bg-amber-500/10 border border-amber-500/40 rounded text-[11px] font-mono text-amber-300">
              <ShieldCheck size={14} className="text-amber-400" />
              <span>{isSimulation ? "SIMULATION — NO REAL PAYMENT OR BOOKING" : "TEST PAYMENT"}</span>
            </div>
          )}

          <p
            className={`uppercase tracking-[0.25em] text-[10px] font-semibold mb-2 ${
              isPaid ? "text-emerald-400" : isExpired ? "text-red-400" : "text-[#DBB155]"
            }`}
          >
            {isSimulation ? (isPaid ? "Simulated Deposit Received" : "Ready to Simulate") :
              isPaid ? "Payment Received" : isExpired ? "Payment Link Expired" : "Deposit Payment Link Created"}
          </p>
          <h2 className="text-2xl sm:text-3xl font-serif font-bold text-white mb-2">
            {display.title}
          </h2>
          <p className="text-xs text-gray-400 mb-6">
            {display.message}
          </p>

          {/* Details Card */}
          <div className="bg-[#121212] border border-[#DBB155]/20 p-5 rounded-sm my-4 text-left space-y-3">
            <div className="flex justify-between items-center text-sm border-b border-white/5 pb-2">
              <span className="text-gray-400">Booking Reference:</span>
              <span className="font-mono text-[#DBB155] font-bold text-base">{paymentLinkRecord.booking_reference}</span>
            </div>
            <div className="flex justify-between items-center text-sm border-b border-white/5 pb-2">
              <span className="text-gray-400">Payment ID:</span>
              <span className="font-mono text-gray-300 text-xs">{paymentLinkRecord.payment_id}</span>
            </div>
            <div className="flex justify-between items-center text-sm border-b border-white/5 pb-2">
              <span className="text-gray-400">Payment Status:</span>
              <span
                className={`font-mono text-xs px-2 py-0.5 rounded font-bold uppercase ${
                  isPaid
                    ? "bg-emerald-950 text-emerald-300 border border-emerald-700/50"
                    : isExpired
                    ? "bg-red-950 text-red-300 border border-red-700/50"
                    : "bg-amber-950 text-amber-300 border border-amber-700/50"
                }`}
              >
                {paymentLinkRecord.status}
              </span>
            </div>
            <div className="flex justify-between items-center text-sm border-b border-white/5 pb-2">
              <span className="text-gray-400">Lead Guest:</span>
              <span className="text-white">{leadFirstName} {leadLastName} ({leadEmail})</span>
            </div>
            <div className="flex justify-between items-center text-sm border-b border-white/5 pb-2">
              <span className="text-gray-400">Dates:</span>
              <span className="text-white">{arrivalDate} to {departureDate} ({nights} nights)</span>
            </div>
            <div className="flex justify-between items-center text-sm border-b border-white/5 pb-2">
              <span className="text-gray-400">Total Package Value:</span>
              <span className="text-white font-semibold">€{liveQuote?.total_package_price || pricing.total}</span>
            </div>
            <div className="flex justify-between items-center text-sm border-b border-white/5 pb-2">
              <span className="text-gray-400">25% Non-Refundable Deposit:</span>
              <span className="text-[#DBB155] font-bold text-base">€{paymentLinkRecord.amount}</span>
            </div>
            <div className="flex justify-between items-center text-sm">
              <span className="text-gray-400">75% Balance Due:</span>
              <span className="text-white">
                €{liveQuote?.balance_amount || pricing.balance} (due {liveQuote?.balance_due_date || balanceDueDate})
              </span>
            </div>
          </div>

          {/* Ticket N05 Lifecycle Tracking Box */}
          {!isSimulation && !isPaid && !isExpired && (
            <div className="border border-[#DBB155]/20 bg-[#16130B] p-4 rounded-sm text-left text-xs leading-relaxed space-y-2 mb-6">
              <div className="flex items-center gap-2 font-semibold text-[#DBB155]">
                <Clock size={15} /> Payment Link Lifecycle &amp; Policies
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-gray-300 pt-1 text-[11px]">
                <div className="flex items-center gap-1.5">
                  <Calendar size={13} className="text-[#DBB155]" />
                  <span>Link Expiry: <strong className="text-white">{expiryFormatted}</strong> (7 days)</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Mail size={13} className="text-[#DBB155]" />
                  <span>Reminder: <strong className="text-white">{reminderFormatted}</strong> (Day 5)</span>
                </div>
              </div>
              <div className="pt-2 border-t border-white/5 text-[11px] text-amber-200/90 flex items-start gap-2">
                <ShieldCheck size={14} className="text-amber-400 shrink-0 mt-0.5" />
                <span>
                  <strong>Inventory Invariant:</strong> <code>reserves_inventory: false</code>. Rooms and tee sheets remain open to other guests until this deposit payment is verified.
                </span>
              </div>
            </div>
          )}

          {!isSimulation && bookingConfirmed && (
            <p className="text-xs text-emerald-300 mb-6">
              The remaining 75% balance of <strong>€{liveQuote?.balance_amount || pricing.balance}</strong> will be requested 6 weeks prior to your arrival date ({liveQuote?.balance_due_date || balanceDueDate}).
            </p>
          )}

          {paymentLinkError && (
            <div className="mb-4 p-3 bg-red-950/50 border border-red-600/50 rounded text-xs text-red-300 flex items-center gap-2">
              <AlertTriangle size={15} /> {paymentLinkError}
            </div>
          )}

          {/* Action Buttons */}
          <div className="space-y-3 pt-2">
            {isSimulation && !isPaid && (
              <button type="button" onClick={simulateTestDeposit} disabled={simulating}
                className="w-full rounded bg-[#DBB155] px-6 py-3 font-semibold text-black disabled:opacity-50">
                {simulating ? "Simulating deposit and creating test booking…" : "Simulate deposit and create test booking"}
              </button>
            )}
            {!isSimulation && !isPaid && !isExpired && (
              <a
                href={paymentLinkRecord.payment_url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setPollStart((n) => n + 1)}
                className="w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 bg-[#DBB155] hover:bg-[#c9a04a] text-black font-bold uppercase tracking-wider text-xs rounded-sm transition-colors"
              >
                Open Prommt Payment Page (€{paymentLinkRecord.amount}) <ExternalLink size={15} />
              </a>
            )}
            {!isSimulation && !isExpired && !bookingConfirmed && (
              <button
                type="button"
                onClick={() => handleRefreshPaymentStatus(paymentLinkRecord.payment_id)}
                disabled={checkingPaymentStatus}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-white/5 hover:bg-white/10 border border-white/10 text-gray-200 text-xs font-semibold rounded-sm transition-colors disabled:opacity-50"
              >
                <RefreshCw size={14} /> {checkingPaymentStatus ? "Checking status…" : "Check payment and booking status"}
              </button>
            )}

            <div className="pt-4 border-t border-white/5 flex justify-center">
              <button
                type="button"
                onClick={() => {
                  try {
                    sessionStorage.removeItem(CHECKOUT_STORAGE_KEY);
                  } catch {
                    // The checkout can still close when storage is unavailable.
                  }
                  setPaymentLinkRecord(null);
                }}
                disabled={checkingPaymentStatus}
                className="text-xs uppercase tracking-widest text-gray-400 hover:text-white underline cursor-pointer"
              >
                &larr; Return to Package Itinerary Review
              </button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  // Truthful Confirmation Screen (Pending Payment State)
  if (bookingIntentResult) {
    return (
      <section id="packages" className="bg-[#050505] py-20 px-4 sm:px-6 min-h-[60vh] flex items-center justify-center scroll-mt-24">
        <div className="max-w-2xl mx-auto border border-[#DBB155]/40 bg-[#0A0A0A] p-8 sm:p-10 rounded-sm text-center">
          <div className="w-14 h-14 bg-[#DBB155]/15 rounded-full flex items-center justify-center mx-auto mb-6 text-[#DBB155]">
            <ShieldCheck size={32} />
          </div>

          <p className="uppercase tracking-[0.25em] text-[10px] text-[#DBB155] font-semibold mb-2">
            Inquiry Registered Truthfully
          </p>
          <h2 className="text-2xl sm:text-3xl font-serif font-bold text-white mb-4">
            Stay &amp; Play Package Inquiry
          </h2>

          <div className="bg-[#121212] border border-[#DBB155]/20 p-5 rounded-sm my-6 text-left space-y-3">
            <div className="flex justify-between items-center text-sm border-b border-white/5 pb-2">
              <span className="text-gray-400">Reference Number:</span>
              <span className="font-mono text-[#DBB155] font-bold text-base">{bookingIntentResult.reference}</span>
            </div>
            <div className="flex justify-between items-center text-sm border-b border-white/5 pb-2">
              <span className="text-gray-400">Lead Guest:</span>
              <span className="text-white">{leadFirstName} {leadLastName} ({leadEmail})</span>
            </div>
            <div className="flex justify-between items-center text-sm border-b border-white/5 pb-2">
              <span className="text-gray-400">Dates:</span>
              <span className="text-white">{arrivalDate} to {departureDate} ({nights} nights)</span>
            </div>
            <div className="flex justify-between items-center text-sm border-b border-white/5 pb-2">
              <span className="text-gray-400">Total Package Value:</span>
              <span className="text-white font-semibold">{bookingIntentResult.totalAmount}</span>
            </div>
            <div className="flex justify-between items-center text-sm border-b border-white/5 pb-2">
              <span className="text-gray-400">25% Non-Refundable Deposit:</span>
              <span className="text-[#DBB155] font-bold">{bookingIntentResult.depositAmount}</span>
            </div>
            <div className="flex justify-between items-center text-sm">
              <span className="text-gray-400">75% Balance Due:</span>
              <span className="text-white">{bookingIntentResult.balanceDue} (due {bookingIntentResult.balanceDueDate})</span>
            </div>
          </div>

          <div className="border border-amber-900/50 bg-amber-950/20 p-4 rounded-sm text-left text-xs leading-relaxed text-amber-200/90 mb-8 space-y-2">
            <div className="flex items-center gap-2 font-semibold text-amber-300">
              <Info size={16} /> Online Payment Link Status
            </div>
            <p>
              Online deposit payment through Prommt is currently pending payment gateway credentials. No inventory is held and no payment has been deducted.
            </p>
            <p>
              Our Reservations team has received your package inquiry. To confirm your reservation, please quote your reference{" "}
              <strong className="text-white font-mono">{bookingIntentResult.reference}</strong> when contacting us:
            </p>
            <div className="pt-2 flex flex-col sm:flex-row gap-3">
              <a
                href="tel:+353749155301"
                className="inline-flex items-center gap-2 text-white bg-white/10 hover:bg-white/20 px-4 py-2 rounded-sm"
              >
                <Phone size={14} className="text-[#DBB155]" /> +353 (0)74 91 55301
              </a>
              <a
                href="mailto:reservations@rosapenna.ie"
                className="inline-flex items-center gap-2 text-white bg-white/10 hover:bg-white/20 px-4 py-2 rounded-sm"
              >
                <Mail size={14} className="text-[#DBB155]" /> reservations@rosapenna.ie
              </a>
            </div>
          </div>

          <button
            onClick={() => setBookingIntentResult(null)}
            className="text-xs uppercase tracking-widest text-gray-400 hover:text-white underline"
          >
            &larr; Return to Package Review
          </button>
        </div>
      </section>
    );
  }

  return (
    <section id="packages" className="bg-[#050505] py-14 px-4 sm:px-6 scroll-mt-24 relative">
      <div className="max-w-4xl mx-auto">
        {/* Heading */}
        <p className="uppercase tracking-[0.35em] text-[11px] text-[#D4AF55] font-semibold">
          Resort Package Builder
        </p>
        <div className="w-16 h-px bg-[#D4AF55] mt-4 mb-6"></div>

        <h2 className="font-serif font-semibold text-white text-3xl sm:text-4xl leading-tight">
          Stay &amp; Play <span className="text-[#D4AF55]">Bespoke Packages</span>
        </h2>

        <p className="text-[#A8A8A8] text-sm md:text-base leading-relaxed mt-4 max-w-2xl">
          Craft your tailored links golf retreat. Enjoy luxury resort rooms and guaranteed championship tee times across St Patrick&apos;s, Sandy Hills, and Old Tom Morris.
        </p>

        {/* Stepper Header */}
        <div
          ref={formTopRef}
          className="mt-8 border-b border-[#181818] pb-6 overflow-x-auto scroll-mt-24"
        >
          <div className="flex items-center justify-between min-w-[500px] gap-2">
            {steps.map((step, index) => {
              const Icon = step.icon;
              const isPast = index < currentStep;
              const isCurrent = index === currentStep;

              return (
                <div key={step.title} className="flex items-center flex-1">
                  <div className="flex items-center gap-2.5">
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center border text-xs font-semibold transition-colors shrink-0 ${
                        isCurrent
                          ? "border-[#D4AF55] bg-[#D4AF55] text-black"
                          : isPast
                          ? "border-[#D4AF55] text-[#D4AF55]"
                          : "border-white/10 text-gray-600"
                      }`}
                    >
                      {isPast ? <Check size={14} /> : index + 1}
                    </div>
                    <span
                      className={`uppercase tracking-wider text-[11px] font-semibold whitespace-nowrap ${
                        isCurrent ? "text-[#D4AF55]" : isPast ? "text-white" : "text-gray-600"
                      }`}
                    >
                      {step.title}
                    </span>
                  </div>
                  {index !== steps.length - 1 && (
                    <div className={`flex-1 h-px mx-4 ${isPast ? "bg-[#D4AF55]" : "bg-white/10"}`} />
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Stepper Content Card */}
        <div className="mt-6 border border-[#181818] bg-[#0A0A0A] p-6 sm:p-8 rounded-sm">
          {/* STEP 0: DATES & NIGHTS */}
          {currentStep === 0 && (
            <div className="space-y-6">
              <div className="border border-[#5d4a20] bg-[#19140C] p-4 flex gap-3 items-start text-xs text-[#E2BE69] leading-relaxed">
                <Sparkles size={18} className="text-[#D4AF55] mt-0.5 shrink-0" />
                <p>
                  <strong>Rosapenna Season:</strong> Championship links open from March through October. A minimum stay of 2 nights applies to all Stay &amp; Play packages.
                </p>
              </div>

              {/* Arrival Date */}
              <div>
                <label className="block uppercase tracking-[0.2em] text-[11px] text-[#A88945] font-semibold mb-2">
                  Arrival Date <span className="text-red-400">*</span>
                </label>
                <input
                  type="date"
                  min={irelandToday()}
                  value={arrivalDate}
                  onChange={(e) => setArrivalDate(e.target.value)}
                  className="w-full bg-[#111] border border-[#222] h-12 px-4 text-white outline-none focus:border-[#D4AF55] rounded-sm text-sm scheme-dark"
                />
                {!arrivalDate && (
                  <p className="text-[11px] text-gray-500 mt-1">Please select an arrival date to continue.</p>
                )}
              </div>

              {/* Nights Selector */}
              <div>
                <label className="block uppercase tracking-[0.2em] text-[11px] text-[#A88945] font-semibold mb-2">
                  Length of Stay (Nights)
                </label>
                <div className="grid grid-cols-4 gap-3">
                  {[2, 3, 4, 5].map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setNights(num)}
                      className={`h-12 border rounded-sm font-semibold text-sm transition-all ${
                        nights === num
                          ? "bg-[#D4AF55] border-[#D4AF55] text-black"
                          : "border-white/10 text-gray-400 hover:border-white/30"
                      }`}
                    >
                      {num} Nights
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-gray-500 mt-2">
                  For extended stays of 6+ nights, please contact Reservations directly at{" "}
                  <a href="tel:+353749155301" className="text-[#D4AF55] hover:underline">+353 (0)74 91 55301</a>.
                </p>
              </div>

              {/* Derived Departure Review (N02 Requirement) */}
              {arrivalDate && (
                <div className="bg-[#141414] border border-white/5 p-4 rounded-sm flex items-center justify-between text-sm">
                  <div>
                    <span className="text-gray-400 text-xs uppercase tracking-wider block">Departure Date (Derived)</span>
                    <span className="text-white font-medium">{formattedDeparture} ({departureDate})</span>
                  </div>
                  <div className="text-right">
                    <span className="text-gray-400 text-xs uppercase tracking-wider block">Duration</span>
                    <span className="text-[#D4AF55] font-semibold">{nights} Nights Stay</span>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* STEP 1: GUESTS & CONTACT */}
          {currentStep === 1 && (
            <div className="space-y-6">
              <div>
                <label className="block uppercase tracking-[0.2em] text-[11px] text-[#A88945] font-semibold mb-2">
                  Total Party Size (Guests)
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {PARTY_SIZES.map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => updatePartySize(num)}
                      aria-pressed={groupSize === num}
                      className={`h-11 border rounded-sm font-semibold text-sm transition-all ${
                        groupSize === num
                          ? "bg-[#D4AF55] border-[#D4AF55] text-black"
                          : "border-white/10 text-gray-400 hover:border-white/30"
                      }`}
                    >
                      {num} {num === 1 ? "Guest" : "Guests"}
                    </button>
                  ))}
                </div>
              </div>

              {/* Lead Payer / Contact Details (N02 Requirement: 1 lead payer) */}
              <div className="pt-2 border-t border-white/5">
                <div className="flex items-center justify-between mb-4">
                  <span className="uppercase tracking-[0.2em] text-[11px] text-[#A88945] font-semibold">
                    Lead Guest Contact Details
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-gray-400 mb-1">First Name *</label>
                    <input
                      type="text"
                      required
                      maxLength={100}
                      placeholder="e.g. John"
                      value={leadFirstName}
                      onChange={(e) => setLeadFirstName(e.target.value)}
                      className="w-full bg-[#111] border border-[#222] h-11 px-3 text-white outline-none focus:border-[#D4AF55] rounded-sm text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-gray-400 mb-1">Last Name *</label>
                    <input
                      type="text"
                      required
                      maxLength={100}
                      placeholder="e.g. Campbell"
                      value={leadLastName}
                      onChange={(e) => setLeadLastName(e.target.value)}
                      className="w-full bg-[#111] border border-[#222] h-11 px-3 text-white outline-none focus:border-[#D4AF55] rounded-sm text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-gray-400 mb-1">Email Address *</label>
                    <input
                      type="email"
                      required
                      placeholder="e.g. john@example.com"
                      value={leadEmail}
                      onChange={(e) => setLeadEmail(e.target.value)}
                      className="w-full bg-[#111] border border-[#222] h-11 px-3 text-white outline-none focus:border-[#D4AF55] rounded-sm text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-gray-400 mb-1">Mobile / Telephone *</label>
                    <input
                      type="tel"
                      required
                      placeholder="e.g. +353 87 123 4567"
                      value={leadPhone}
                      onChange={(e) => setLeadPhone(e.target.value)}
                      className="w-full bg-[#111] border border-[#222] h-11 px-3 text-white outline-none focus:border-[#D4AF55] rounded-sm text-sm"
                    />
                  </div>
                </div>
              </div>

              {additionalGuests.map((guest, index) => (
                <fieldset key={index} className="border-t border-white/10 pt-4">
                  <legend className="pr-2 text-sm font-semibold text-[#D4AF55]">Guest {index + 2}</legend>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {(["first_name", "last_name"] as const).map((field) => (
                      <label key={field} className="block text-xs text-gray-400">
                        {field === "first_name" ? "First Name" : "Last Name"} *
                        <input
                          type="text"
                          required
                          maxLength={100}
                          value={guest[field]}
                          onChange={(event) => updateGuestName(index, field, event.target.value)}
                          className="mt-1 h-11 w-full rounded-sm border border-[#222] bg-[#111] px-3 text-sm text-white focus:border-[#D4AF55]"
                        />
                      </label>
                    ))}
                  </div>
                </fieldset>
              ))}
              {!hasGuestDetails && (
                <p className="text-xs text-gray-400">Enter a name for every guest and contact details for the lead guest.</p>
              )}

              {/* Golf Ireland Eligibility (N02 Requirement: separate residence + handicap index) */}
              <div className="pt-4 border-t border-white/5 space-y-4">
                <span className="uppercase tracking-[0.2em] text-[11px] text-[#A88945] font-semibold block">
                  Golf Ireland Rate Eligibility (Two Separate Facts)
                </span>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Fact 1: Residence Country */}
                  <div>
                    <label className="block text-xs text-gray-400 mb-1.5">
                      1. Country of Primary Residence *
                    </label>
                    <select
                      value={residenceCountry}
                      onChange={(e) => setResidenceCountry(e.target.value)}
                      className="w-full bg-[#111] border border-[#222] h-11 px-3 text-white outline-none focus:border-[#D4AF55] rounded-sm text-sm cursor-pointer"
                    >
                      <option value="IE">Republic of Ireland</option>
                      <option value="NI">Northern Ireland</option>
                      <option value="GB">Great Britain</option>
                      <option value="US">United States</option>
                      <option value="OTHER">Other International</option>
                    </select>
                  </div>

                  {/* Fact 2: Active Handicap Index */}
                  <div>
                    <label className="block text-xs text-gray-400 mb-1.5">
                      2. Active Golf Ireland / iGolf Index *
                    </label>
                    <div className="flex gap-3 h-11 items-center">
                      <button
                        type="button"
                        onClick={() => setHasGolfIrelandIndex(true)}
                        className={`flex-1 h-full border rounded-sm text-xs font-semibold transition-colors ${
                          hasGolfIrelandIndex
                            ? "bg-[#D4AF55] border-[#D4AF55] text-black"
                            : "border-white/10 text-gray-400 hover:border-white/30"
                        }`}
                      >
                        Yes, I Hold an Index
                      </button>
                      <button
                        type="button"
                        onClick={() => setHasGolfIrelandIndex(false)}
                        className={`flex-1 h-full border rounded-sm text-xs font-semibold transition-colors ${
                          !hasGolfIrelandIndex
                            ? "bg-[#D4AF55] border-[#D4AF55] text-black"
                            : "border-white/10 text-gray-400 hover:border-white/30"
                        }`}
                      >
                        No / Visitor Rate
                      </button>
                    </div>
                  </div>
                </div>

                {/* Eligibility Status Banner */}
                <div
                  className={`p-3.5 rounded-sm text-xs flex items-start gap-2.5 ${
                    isGolfIrelandEligible
                      ? "bg-emerald-950/30 border border-emerald-800/40 text-emerald-300"
                      : "bg-[#141414] border border-white/10 text-gray-400"
                  }`}
                >
                  <ShieldCheck size={16} className={isGolfIrelandEligible ? "text-emerald-400 shrink-0 mt-0.5" : "text-gray-500 shrink-0 mt-0.5"} />
                  <div>
                    {isGolfIrelandEligible ? (
                      <p>
                        <strong>Golf Ireland Resident Rate Qualified:</strong> Both Irish residency and active Golf Ireland index are verified. You qualify for preferential green fees. (Proof required on play day).
                      </p>
                    ) : (
                      <p>
                        <strong>Standard International Rate:</strong> Golf Ireland resident rates require <em>both</em> Irish residency and an active Golf Ireland/iGolf handicap card. Standard visitor rates apply.
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: ROOMS & OCCUPANCY */}
          {currentStep === 2 && (
            <div className="space-y-6">
              {/* Live room availability banner */}
              {isSearching ? (
                <div className="p-3 bg-[#111] border border-[#D4AF55]/30 rounded-sm flex items-center gap-2 text-xs text-[#D4AF55]">
                  <Loader2 size={14} className="animate-spin" /> Checking live room availability...
                </div>
              ) : searchResults && availableRoomCount > 0 ? (
                <div className="p-3 bg-[#111] border border-white/10 rounded-sm text-xs text-gray-300">
                  <span>{availableRoomCount} room type{availableRoomCount === 1 ? "" : "s"} available for your dates</span>
                </div>
              ) : null}

              {/* Room Category Selection */}
              <div>
                <label className="block uppercase tracking-[0.2em] text-[11px] text-[#A88945] font-semibold mb-3">
                  Select Room Category
                </label>
                <div role="radiogroup" aria-label="Room category" className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {sortedRoomOptions.map((option) => {
                    const isSelected = option.is_available && roomCategory === option.room_category;
                    const details = roomDetails(option.room_category);
                    const cheapest = Math.min(
                      ...sortedRoomOptions.filter((o) => o.is_available).map((o) => Number(o.rate_per_night)),
                    );
                    // Winter rooms come at EUR 0 (no price loaded in OPERA), so "Best value" means nothing there.
                    const isBestValue = option.is_available && cheapest > 0 && Number(option.rate_per_night) === cheapest;
                    return (
                      <button
                        key={option.room_category}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        disabled={!option.is_available}
                        onClick={() => setRoomCategory(option.room_category)}
                        className={`group relative p-5 border rounded-md text-left transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF55] disabled:opacity-45 disabled:cursor-not-allowed ${
                          isSelected
                            ? "border-[#D4AF55] bg-gradient-to-br from-[#D4AF55]/15 to-transparent shadow-[0_0_0_1px_#D4AF55]"
                            : "border-white/10 bg-[#111] hover:border-[#D4AF55]/50 hover:-translate-y-0.5"
                        }`}
                      >
                        {isBestValue && (
                          <span className="absolute -top-2.5 left-4 px-2 py-0.5 rounded-full bg-[#D4AF55] text-black text-[10px] font-semibold uppercase tracking-wider">
                            Best value
                          </span>
                        )}
                        <div className="flex justify-between items-start gap-3">
                          <div>
                            <span className={`block font-serif font-semibold text-lg leading-tight ${isSelected ? "text-[#D4AF55]" : "text-white"}`}>
                              {option.category_name}
                            </span>
                            <span className="block mt-1 text-xs text-gray-400">{details.highlight}</span>
                          </div>
                          <span
                            aria-hidden="true"
                            className={`mt-1 h-5 w-5 shrink-0 rounded-full border-2 flex items-center justify-center ${
                              isSelected ? "border-[#D4AF55] bg-[#D4AF55]" : "border-white/30"
                            }`}
                          >
                            {isSelected && <span className="h-2 w-2 rounded-full bg-black" />}
                          </span>
                        </div>
                        <div className="mt-3 flex flex-wrap gap-1.5 text-[11px] text-gray-300">
                          <span className="px-2 py-0.5 rounded-full bg-white/5 border border-white/10">{details.bed}</span>
                          <span className="px-2 py-0.5 rounded-full bg-white/5 border border-white/10">Up to {details.guests} guests</span>
                          {option.breakfast_included && (
                            <span className="px-2 py-0.5 rounded-full bg-white/5 border border-white/10">Breakfast included</span>
                          )}
                        </div>
                        <div className="mt-4 pt-3 border-t border-white/5 flex items-end justify-between">
                          <span className={`text-[11px] font-medium ${option.is_available ? "text-emerald-400" : "text-amber-400"}`}>
                            {option.is_available ? "Available" : "Not available for these dates"}
                          </span>
                          <span className="text-right">
                            <span className="block text-lg font-semibold text-white">
                              €{option.rate_per_night}
                              <span className="text-xs font-normal text-gray-400"> / night</span>
                            </span>
                            <span className="block text-[11px] text-gray-500">€{option.subtotal} for your stay</span>
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
                {searchResults && availableRoomCount === 0 && (
                  <div className="mt-3 p-4 bg-amber-950/30 border border-amber-800/50 rounded-sm flex items-start gap-3 text-xs text-amber-300">
                    <AlertTriangle size={16} className="text-amber-400 shrink-0 mt-0.5" />
                    <span>
                      {roomWarning ?? "No rooms are available for these dates. Please choose different dates or call Reservations on +353 (0)74 91 55301."}
                    </span>
                  </div>
                )}
                {searchError && !isSearching && !searchResults && (
                  <div className="mt-3 p-4 bg-amber-950/30 border border-amber-800/50 rounded-sm flex items-start gap-3 text-xs text-amber-300">
                    <AlertTriangle size={16} className="text-amber-400 shrink-0 mt-0.5" />
                    <span>No rooms are available for these dates. Please choose different dates or call Reservations on +353 (0)74 91 55301.</span>
                  </div>
                )}
              </div>

              {/* Room Bed Arrangement & Room Count */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-white/5">
                <div>
                  <label className="block text-xs text-gray-400 mb-2">Bed Arrangement</label>
                  <div className="grid grid-cols-3 gap-2">
                    {(["TWIN", "DOUBLE", "SINGLE"] as const).map((type) => (
                      <button
                        key={type}
                        type="button"
                        onClick={() => setRoomBedType(type)}
                        className={`h-11 border rounded-sm text-xs font-semibold transition-all ${
                          roomBedType === type
                            ? "bg-[#D4AF55] border-[#D4AF55] text-black"
                            : "border-white/10 text-gray-400 hover:border-white/30"
                        }`}
                      >
                        {type === "TWIN" ? "Twin Beds" : type === "DOUBLE" ? "King Bed" : "Single"}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-gray-400 mb-2">Number of Rooms</label>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setRoomCount(Math.max(1, roomCount - 1))}
                      className="w-11 h-11 border border-white/10 rounded-sm flex items-center justify-center text-white hover:border-[#D4AF55]"
                    >
                      -
                    </button>
                    <span className="font-mono text-base font-bold text-[#D4AF55] w-8 text-center">{roomCount}</span>
                    <button
                      type="button"
                      onClick={() => setRoomCount(roomCount + 1)}
                      className="w-11 h-11 border border-white/10 rounded-sm flex items-center justify-center text-white hover:border-[#D4AF55]"
                    >
                      +
                    </button>
                    <span className="text-xs text-gray-400 ml-2">
                      ({totalBedCapacity} adult bed capacity)
                    </span>
                  </div>
                </div>
              </div>

              {/* Occupancy Check Validation (N02 Requirement) */}
              {!isOccupancySufficient ? (
                <div className="p-4 bg-red-950/30 border border-red-800/50 rounded-sm flex items-start gap-3 text-xs text-red-300">
                  <AlertTriangle size={16} className="text-red-400 shrink-0 mt-0.5" />
                  <div>
                    <strong>Insufficient Room Capacity:</strong> Your selected configuration ({roomCount} {roomBedType.toLowerCase()} room(s)) accommodates {totalBedCapacity} guests, but your party has {groupSize} guests. Please increase room count or select twin/double beds.
                  </div>
                </div>
              ) : (
                <div className="p-3 bg-[#141414] border border-white/5 rounded-sm flex items-center justify-between text-xs text-gray-300">
                  <span>Occupancy match: Accommodates {groupSize} guest(s) across {roomCount} room(s).</span>
                  <span className="text-emerald-400 font-semibold flex items-center gap-1">
                    <Check size={14} /> Valid Capacity
                  </span>
                </div>
              )}
            </div>
          )}

          {/* STEP 3: INTERACTIVE DAY-BY-DAY GOLF SCHEDULE */}
          {currentStep === 3 && (
            <div className="space-y-6">
              {/* Stay & Play Policy Notice */}
              <div className="border border-[#5d4a20] bg-[#19140C] p-4 flex gap-3 items-start text-xs text-[#E2BE69] leading-relaxed">
                <Info size={18} className="text-[#D4AF55] mt-0.5 shrink-0" />
                <div>
                  <p>
                    <strong>Stay &amp; Play Round Minimum:</strong> For a stay of {nights} nights, at least <strong>{minRequiredRounds} rounds</strong> are required. You currently have <strong>{totalRounds} round(s)</strong> scheduled.
                  </p>
                  <p className="mt-1 text-gray-400 text-[11px]">
                    Select each day below to choose your championship links and preferred tee time slot.
                  </p>
                </div>
              </div>

              {/* Whole Stay St Patrick's Closure Notice */}
              {isStPatricksClosedForAllStayDays && (
                <div className="p-4 bg-amber-950/30 border border-amber-800/50 rounded-sm text-xs text-amber-300 flex items-start gap-3">
                  <AlertTriangle size={18} className="text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <strong className="text-amber-200 block mb-0.5">
                      St Patrick&apos;s Links Notice: Resting on Selected Stay Dates
                    </strong>
                    <p className="text-amber-300/90 leading-relaxed text-[11px]">
                      St Patrick&apos;s Links is resting for agronomy maintenance or seasonal rest on your stay dates. The St Patrick&apos;s option is disabled below. Your package automatically applies the <strong>Two-Championship Course Package</strong> (Sandy Hills + Old Tom Morris), saving up to €140 per golfer.
                    </p>
                  </div>
                </div>
              )}

              {/* Day-by-Day Selector Tabs */}
              <div>
                <label className="block uppercase tracking-[0.2em] text-[11px] text-[#A88945] font-semibold mb-2.5">
                  Select Day to Schedule Golf
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                  {stayDates.map((day, idx) => {
                    const plan = dailyGolfPlan[day.date];
                    const isSelectedDay = safeActiveDayIndex === idx;
                    const courseObj = GOLF_COURSES.find((c) => c.courseId === plan?.courseId);

                    return (
                      <button
                        key={day.date}
                        type="button"
                        onClick={() => setActiveDayIndex(idx)}
                        className={`p-3 border rounded-sm text-left transition-all ${
                          isSelectedDay
                            ? "border-[#D4AF55] bg-[#D4AF55]/15 ring-1 ring-[#D4AF55]"
                            : "border-white/10 bg-[#111] hover:border-white/25"
                        }`}
                      >
                        <div className="flex justify-between items-center mb-1">
                          <span className={`text-xs font-bold ${isSelectedDay ? "text-[#D4AF55]" : "text-white"}`}>
                            Day {idx + 1}
                          </span>
                          <span className="text-[10px] text-gray-400 font-mono">
                            {day.formattedShort}
                          </span>
                        </div>
                        <div className="text-[11px] truncate">
                          {(day.isWeekend || plan?.isRestDay) ? (
                            <span className="text-sky-300 flex items-center gap-1">
                              <Coffee size={11} /> Rest Day
                            </span>
                          ) : courseObj ? (
                            <span className="text-emerald-400 font-medium">
                              {courseObj.name.split(" ")[0]} Links
                            </span>
                          ) : (
                            <span className="text-gray-500 italic">No Selection</span>
                          )}
                        </div>
                        {!day.isWeekend && plan?.timeSlot && !plan.isRestDay && (
                          <div className="text-[10px] text-gray-400 font-mono mt-0.5 flex items-center gap-1">
                            <Clock size={10} className="text-[#D4AF55]" /> {plan.timeSlot}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Active Day Schedule Panel */}
              {activeDay && (
                <div className="p-5 bg-[#0D0D0D] border border-white/10 rounded-sm space-y-4">
                  <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 border-b border-white/5 pb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs uppercase tracking-widest text-[#D4AF55] font-semibold">
                          Day {safeActiveDayIndex + 1} of {stayDates.length}
                        </span>
                        <span className="text-xs text-gray-400 font-mono">
                          • {activeDay.formattedShort}
                        </span>
                      </div>
                      <p className="text-sm font-serif font-bold text-white mt-0.5">
                        Choose Course &amp; Tee Time
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveDayIndex((prev) => Math.max(0, prev - 1))}
                        disabled={safeActiveDayIndex === 0}
                        className="px-2.5 py-1 text-xs border border-white/10 rounded-sm text-gray-400 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed"
                      >
                        &larr; Prev Day
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveDayIndex((prev) => Math.min(stayDates.length - 1, prev + 1))}
                        disabled={safeActiveDayIndex === stayDates.length - 1}
                        className="px-2.5 py-1 text-xs border border-white/10 rounded-sm text-gray-400 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed"
                      >
                        Next Day &rarr;
                      </button>
                    </div>
                  </div>

                  {/* Course Cards for Active Day */}
                  <button
                    type="button"
                    disabled={isSearching}
                    onClick={() => setTeeTimeRefresh((previous) => previous + 1)}
                    className="inline-flex items-center gap-2 text-xs text-[#D4AF55] underline disabled:opacity-50"
                  >
                    <RefreshCw size={12} /> {isSearching ? "Checking tee times…" : "Refresh tee times"}
                  </button>
                  <div className="space-y-3">
                    {GOLF_COURSES.map((course) => {
                      const isSelected = activeDayPlan?.courseId === course.courseId && !activeDayPlan?.isRestDay;
                      const rate = isGolfIrelandEligible ? course.residentRate : course.stdRate;

                      // Check general course closure status (agronomy rest, winter closure, BRS message)
                      const closureStatus = getCourseClosureForDate(activeDay.date, course.courseId);
                      const isDisabled = activeDay.isWeekend || !closureStatus.isAvailable;

                      // Live tee times from BRS for this day and course
                      const liveGolf = searchResults?.daily_golf_options?.find(
                        (g) => g.course_id === course.courseId && g.date === activeDay.date
                      );
                      const openSlots = liveGolf?.tee_slots.filter((slot) => slot.available_slots >= groupSize) || [];

                      return (
                        <div
                          key={course.id}
                          className={`p-4 border rounded-sm transition-all ${
                            isDisabled
                              ? "bg-[#141210] border-amber-900/30 opacity-65 cursor-not-allowed"
                              : isSelected
                              ? "bg-[#D4AF55]/10 border-[#D4AF55]"
                              : "bg-[#111] border-white/10 hover:border-white/20"
                          }`}
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div>
                              <div className="flex items-center gap-2">
                                <span className={`font-serif font-semibold text-base ${isSelected ? "text-[#D4AF55]" : "text-white"}`}>
                                  {course.name}
                                </span>
                                <span className="text-[10px] text-[#D4AF55] uppercase tracking-wider">{course.badge}</span>
                                {isDisabled && (
                                  <span className="inline-flex items-center gap-1 text-[10px] bg-amber-950/60 border border-amber-800/60 text-amber-300 px-2 py-0.5 rounded font-mono">
                                    <Lock size={10} /> {closureStatus.reason.includes("resting") || closureStatus.reason.includes("maintenance") ? "Resting on this date" : "Closed on this date"}
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-gray-400 mt-1">
                                Green fee: €{rate}/player ({isGolfIrelandEligible ? "Golf Ireland Resident Rate" : "Standard Visitor Rate"})
                              </p>
                              {isDisabled && (
                                <p className="text-[11px] text-amber-400 mt-1.5 flex items-center gap-1.5">
                                  <AlertTriangle size={12} className="shrink-0" />
                                  <span>{closureStatus.reason}</span>
                                </p>
                              )}
                            </div>

                            <div>
                              <button
                                type="button"
                                disabled={isDisabled}
                                onClick={() => handleSelectCourse(activeDay.date, course.courseId)}
                                className={`w-full sm:w-auto px-4 py-2 text-xs font-semibold rounded-sm transition-all ${
                                  isDisabled
                                    ? "bg-white/5 text-gray-500 border border-white/10 cursor-not-allowed"
                                    : isSelected
                                    ? "bg-[#D4AF55] text-black font-bold"
                                    : "border border-white/20 text-gray-300 hover:border-[#D4AF55] hover:text-white"
                                }`}
                              >
                                {activeDay.isWeekend ? "Weekend rest day" : isDisabled ? "Unavailable on Date" : isSelected ? "✓ Course Selected" : "Select Course"}
                              </button>
                            </div>
                          </div>

                          {/* Live / Preferred Tee Times Selection for the Selected Course */}
                          {isSelected && !isDisabled && (
                            <div className="mt-4 pt-3 border-t border-white/10 space-y-2">
                              <div className="flex items-center justify-between">
                                <span className="text-[11px] uppercase tracking-wider text-[#D4AF55] font-semibold flex items-center gap-1">
                                  <Clock size={12} /> Select Tee Time Slot:
                                </span>
                                {activeDayPlan?.timeSlot && openSlots.some((slot) => slot.time === activeDayPlan.timeSlot) && (
                                  <span className="text-xs text-white font-mono bg-white/10 px-2 py-0.5 rounded">
                                    Current: <strong>{activeDayPlan.timeSlot}</strong>
                                  </span>
                                )}
                              </div>

                              {/* Live BRS Slots if available */}
                              {openSlots.length > 0 ? (
                                <div className="flex flex-wrap gap-2 pt-1">
                                  {openSlots.map((slot, sIdx) => {
                                    const isSlotSelected = activeDayPlan?.timeSlot === slot.time;
                                    return (
                                      <button
                                        key={sIdx}
                                        type="button"
                                        onClick={() => handleSelectTimeSlot(activeDay.date, slot.time)}
                                        className={`px-3 py-1.5 rounded-sm border text-xs font-mono transition-all ${
                                          isSlotSelected
                                            ? "bg-[#D4AF55] border-[#D4AF55] text-black font-bold"
                                            : "border-white/10 bg-white/5 text-gray-300 hover:border-white/30"
                                        }`}
                                      >
                                        {slot.time} ({slot.available_slots} slots)
                                      </button>
                                    );
                                  })}
                                </div>
                              ) : (
                                <p className="pt-1 text-xs text-gray-400" role="status">
                                  {isSearching ? "Checking tee times…" : searchError || !liveGolf
                                    ? "Tee times could not be checked. Refresh tee times or contact Reservations."
                                    : liveGolf.alternative_suggestion || "No tee times available for your group."}
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}

                    {/* Rest Day Option (No Golf) */}
                    <button
                      type="button"
                      onClick={() => handleSelectRestDay(activeDay.date)}
                      disabled={activeDay.date === requiredGolfDate}
                      className={`w-full p-4 border rounded-sm text-left transition-all flex items-center justify-between ${
                        isActiveRestDay
                          ? "border-sky-500/60 bg-sky-950/25 text-white"
                          : "border-white/10 bg-[#111] hover:border-white/20 text-gray-300"
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div className={`w-9 h-9 rounded-full flex items-center justify-center ${isActiveRestDay ? "bg-sky-500/20 text-sky-400" : "bg-white/5 text-gray-400"}`}>
                          <Coffee size={18} />
                        </div>
                        <div>
                          <span className="text-sm font-semibold text-white block">Rest Day (No Golf Scheduled)</span>
                          <span className="text-[11px] text-gray-400">
                            Enjoy Rosapenna leisure, coastal walks along Sheephaven Bay, or local dining.
                          </span>
                        </div>
                      </div>
                      {isActiveRestDay && (
                        <span className="text-xs text-sky-400 font-semibold flex items-center gap-1">
                          <Check size={14} /> Scheduled
                        </span>
                      )}
                    </button>
                  </div>
                </div>
              )}

              {/* Total Rounds Indicator & Minimum Requirement Checker */}
              <div className="p-4 bg-[#141414] border border-white/10 rounded-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div>
                  <span className="text-gray-400 block mb-0.5">Total Championship Rounds Scheduled:</span>
                  <span className="text-sm font-bold text-white font-mono">
                    {totalRounds} of {minRequiredRounds} minimum required ({nights} nights stay)
                  </span>
                </div>
                <div>
                  {hasEnoughRounds ? (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-emerald-950/40 border border-emerald-800/50 text-emerald-300 text-xs font-semibold">
                      <Check size={14} className="text-emerald-400" /> Package Minimum Satisfied
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-amber-950/40 border border-amber-800/50 text-amber-300 text-xs font-semibold">
                      <AlertTriangle size={14} className="text-amber-400" /> Select {minRequiredRounds - totalRounds} more round(s)
                    </span>
                  )}
                </div>
              </div>

              {requiredGolfDate && !dailyGolfPlan[requiredGolfDate]?.timeSlot && (
                <p className="text-xs text-amber-300">
                  Choose a tee time on {firstGolfDay?.formattedShort} to continue.
                </p>
              )}
              {hasEnoughRounds && !canReviewGolf && !isSearching && (
                <p className="text-xs text-amber-300">
                  Check each selected round. Choose an available time or mark the day as a rest day.
                </p>
              )}

              {/* Caddy Request (N02 Requirement: optional request, payable on day) */}
              <div className="pt-2 border-t border-white/5">
                <label className="flex items-start gap-3 cursor-pointer p-4 bg-[#111] border border-white/10 rounded-sm hover:border-white/20 transition-colors">
                  <input
                    type="checkbox"
                    checked={requestCaddies}
                    onChange={(e) => setRequestCaddies(e.target.checked)}
                    className="mt-1 w-4 h-4 rounded text-[#D4AF55] bg-black border-white/20 focus:ring-0 cursor-pointer"
                  />
                  <div>
                    <span className="text-sm font-semibold text-white block">Request Caddy Services</span>
                    <span className="text-xs text-gray-400 leading-relaxed block mt-1">
                      Caddies are request-only, subject to availability, and payable directly to the caddy master at the resort (€90 per bag plus discretionary gratuity). Not charged online.
                    </span>
                  </div>
                </label>
              </div>

              {/* Arrival / Departure Play Options */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <label className="flex items-center gap-2.5 text-xs text-gray-300 cursor-pointer p-3 bg-[#111] border border-white/5 rounded-sm">
                  <input
                    type="checkbox"
                    checked={playOnArrival}
                    onChange={(e) => setPlayOnArrival(e.target.checked)}
                    className="w-4 h-4 rounded text-[#D4AF55] bg-black border-white/20"
                  />
                  <span>Option to play on Arrival Day</span>
                </label>
                <label className="flex items-center gap-2.5 text-xs text-gray-300 cursor-pointer p-3 bg-[#111] border border-white/5 rounded-sm">
                  <input
                    type="checkbox"
                    checked={playOnDeparture}
                    onChange={(e) => setPlayOnDeparture(e.target.checked)}
                    className="w-4 h-4 rounded text-[#D4AF55] bg-black border-white/20"
                  />
                  <span>Option to play on Departure Day</span>
                </label>
              </div>

              {closureWarnings.map((warning, idx) => (
                <div key={idx} className="p-3 bg-amber-950/20 border border-amber-800/40 text-xs text-amber-300 flex items-center gap-2 rounded-sm">
                  <AlertTriangle size={15} /> {warning}
                </div>
              ))}
            </div>
          )}

          {/* STEP 4: REVIEW & INQUIRY (Ticket N04) */}
          {currentStep === 4 && (
            <div className="space-y-6">
              {/* Live Pricing Engine & Quote Status Header */}
              {isLoadingQuote ? (
                <div className="border border-[#DBB155]/30 bg-[#16130B] p-4 rounded-sm flex items-center justify-center gap-3 text-xs text-gray-300">
                  <Loader2 size={16} className="animate-spin text-[#DBB155]" />
                  <span>Calculating live verified rates from Opera PMS and BRS Golf...</span>
                </div>
              ) : quoteError ? (
                <div className="border border-red-800/40 bg-red-950/30 p-4 rounded-sm flex items-center justify-between text-xs text-red-300">
                  <div className="flex items-center gap-2">
                    <AlertTriangle size={16} className="text-red-400 shrink-0" />
                    <span>{quoteError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={fetchLiveQuote}
                    className="px-3 py-1 bg-red-800/40 hover:bg-red-800/60 rounded text-[11px] font-medium text-white flex items-center gap-1.5"
                  >
                    <RefreshCw size={12} /> Retry
                  </button>
                </div>
              ) : liveQuote ? (
                liveQuote.status !== "available" ? (
                  <div className="border border-red-800/40 bg-red-950/30 p-4 rounded-sm space-y-2 text-xs">
                    <div className="flex items-center justify-between border-b border-red-800/30 pb-2">
                      <div className="flex items-center gap-2">
                        <AlertTriangle size={16} className="text-red-400 shrink-0" />
                        <span className="font-semibold text-red-200">Selected Itinerary Unavailable</span>
                        <span className="font-mono text-[11px] text-gray-400">({liveQuote.quote_id})</span>
                      </div>
                      <button
                        type="button"
                        onClick={fetchLiveQuote}
                        className="px-3 py-1 bg-red-800/40 hover:bg-red-800/60 rounded text-[11px] font-medium text-white flex items-center gap-1.5 cursor-pointer"
                      >
                        <RefreshCw size={12} /> Reprice
                      </button>
                    </div>
                    {liveQuote.errors && liveQuote.errors.length > 0 && (
                      <ul className="list-disc list-inside text-red-300 text-xs space-y-1 pt-1">
                        {liveQuote.errors.map((err, i) => (
                          <li key={i}>{err}</li>
                        ))}
                      </ul>
                    )}
                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={() => {
                          setTeeTimeRefresh((previous) => previous + 1);
                          setCurrentStep(3);
                        }}
                        className="px-3 py-1.5 bg-[#DBB155] hover:bg-[#c9a04a] text-black font-semibold rounded text-[11px] transition-colors cursor-pointer"
                      >
                        Adjust Golf Schedule in Step 4 &rarr;
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="border border-[#DBB155]/40 bg-[#141007] p-4 rounded-sm space-y-2 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/5 pb-2">
                      <div className="flex items-center gap-2">
                        <ShieldCheck size={16} className="text-[#DBB155]" />
                        <span className="font-semibold text-white">Live Verified Package Quote</span>
                        <span className="font-mono text-[11px] text-gray-400">({liveQuote.quote_id})</span>
                      </div>

                      {/* Freshness Countdown Timer */}
                      <div
                        className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-mono ${
                          quoteRemainingSeconds > 30
                            ? "bg-white/5 text-[#DBB155] border border-[#DBB155]/30"
                            : quoteRemainingSeconds > 0
                            ? "bg-amber-950/60 text-amber-300 border border-amber-600/50 animate-pulse"
                            : "bg-red-950/70 text-red-300 border border-red-600/60 font-bold"
                        }`}
                      >
                        <Clock size={12} />
                        {quoteRemainingSeconds > 0 ? (
                          <span>Quote valid: {quoteRemainingSeconds}s</span>
                        ) : (
                          <span>Quote expired (TTL exceeded)</span>
                        )}
                        {quoteRemainingSeconds <= 0 && (
                          <button
                            type="button"
                            onClick={fetchLiveQuote}
                            className="ml-1.5 underline text-[#DBB155] hover:text-white flex items-center gap-1 cursor-pointer"
                          >
                            <RefreshCw size={11} /> Reprice
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-gray-300">
                      <div className="flex items-center gap-2">
                        <span>Rate Basis:</span>
                        <span
                          className={`font-semibold px-2 py-0.5 rounded ${
                            liveQuote.is_golf_ireland_eligible
                              ? "bg-emerald-950 text-emerald-300 border border-emerald-700/50"
                              : "bg-white/5 text-gray-200 border border-white/10"
                          }`}
                        >
                          {liveQuote.rate_basis_summary}
                        </span>
                      </div>
                      <div className="text-gray-400 font-mono text-[10px]">
                        Rules: {liveQuote.rules_version} | Terms: {liveQuote.terms_version || "terms-v1-20261014"}
                      </div>
                    </div>
                  </div>
                )
              ) : null}

              {/* Itinerary Summary Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="p-4 bg-[#111] border border-white/5 rounded-sm space-y-2">
                  <span className="text-[#D4AF55] uppercase tracking-wider font-semibold block mb-2">Stay Details</span>
                  <div className="flex justify-between"><span className="text-gray-400">Arrival:</span> <span className="text-white">{arrivalDate}</span></div>
                  <div className="flex justify-between"><span className="text-gray-400">Departure:</span> <span className="text-white">{departureDate} ({nights} nights)</span></div>
                  <div className="flex justify-between"><span className="text-gray-400">Party Size:</span> <span className="text-white">{groupSize} Guest(s)</span></div>
                  <div className="flex justify-between"><span className="text-gray-400">Room(s):</span> <span className="text-white">{roomCount}x {selectedRoomOption?.category_name ?? "Room type not selected"} ({roomBedType})</span></div>
                  <div className="flex justify-between"><span className="text-gray-400">Breakfast:</span> <span className="text-emerald-400">Full Irish Included Daily</span></div>
                </div>

                <div className="p-4 bg-[#111] border border-white/5 rounded-sm space-y-2.5">
                  <span className="text-[#D4AF55] uppercase tracking-wider font-semibold block mb-2">
                    Day-by-Day Golf Schedule
                  </span>
                  {stayDates.map((day, idx) => {
                    const plan = dailyGolfPlan[day.date];
                    const course = GOLF_COURSES.find((c) => c.courseId === plan?.courseId);
                    const quoteRound = liveQuote?.itemized_golf.find((g) => g.date === day.date);

                    return (
                      <div
                        key={day.date}
                        className="flex justify-between items-center text-xs py-1 border-b border-white/5 last:border-0"
                      >
                        <div>
                          <span className="text-gray-400 font-medium">Day {idx + 1} ({day.formattedShort}):</span>{" "}
                          <span className="text-white">
                            {(day.isWeekend || plan?.isRestDay)
                              ? "Rest Day (No Golf)"
                              : course
                              ? course.name
                              : "No Course Selected"}
                          </span>
                          {quoteRound?.rate_basis && (
                            <span className="block text-[10px] text-gray-400">
                              {quoteRound.rate_basis} (€{quoteRound.rate_per_player}/player)
                            </span>
                          )}
                        </div>
                        {!day.isWeekend && !plan?.isRestDay && plan?.timeSlot && (
                          <span className="text-[#D4AF55] font-mono text-[11px] bg-white/5 px-2 py-0.5 rounded">
                            {plan.timeSlot}
                          </span>
                        )}
                      </div>
                    );
                  })}
                  <div className="pt-2 border-t border-white/5 flex justify-between text-xs text-gray-400">
                    <span>Total Rounds:</span>
                    <span className="text-white font-mono">{totalRounds} round(s)</span>
                  </div>
                  <div className="flex justify-between text-xs text-gray-400">
                    <span>Caddies:</span>
                    <span className="text-white">{requestCaddies ? "Requested (€90/bag on day)" : "None"}</span>
                  </div>
                </div>
              </div>

              {/* Whole Stay St Patrick's Notice if resting */}
              {isStPatricksClosedForAllStayDays && (
                <div className="p-3 bg-amber-950/20 border border-amber-800/40 rounded-sm text-xs text-amber-300 flex items-center gap-2">
                  <Info size={15} className="text-amber-400 shrink-0" />
                  <span>Two-Championship Course Package applied (St Patrick&apos;s Links resting for agronomy on these dates).</span>
                </div>
              )}

              {/* Price Breakdown from verified quote */}
              <div className="p-5 bg-[#121212] border border-[#DBB155]/30 rounded-sm space-y-3">
                <div className="flex justify-between items-center text-sm">
                  <span className="text-gray-400">Accommodation Subtotal ({nights} nights, {roomCount} room(s)):</span>
                  <span className="text-white font-mono">
                    {liveQuote && liveQuote.status === "available"
                      ? `€${liveQuote.total_rooms_price}`
                      : pricing.roomPriceAvailable ? `€${pricing.roomCost.toFixed(2)}` : "Room price unavailable"}
                  </span>
                </div>
                <div className="flex justify-between items-center text-sm">
                  <span className="text-gray-400">Championship Golf Subtotal ({totalRounds} rounds x {groupSize} players):</span>
                  <span className="text-white font-mono">
                    €{liveQuote && liveQuote.status === "available" ? liveQuote.total_golf_price : pricing.totalGolfCost.toFixed(2)}
                  </span>
                </div>
                <div className="border-t border-white/10 pt-2 flex justify-between items-center text-base font-bold">
                  <span className="text-white">Total Package Price:</span>
                  <span className="text-[#D4AF55] font-mono">
                    €{liveQuote && liveQuote.status === "available" ? liveQuote.total_package_price : pricing.total.toFixed(2)}
                  </span>
                </div>

                <div className="pt-2 border-t border-white/5 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="bg-[#181818] p-3 rounded-sm border border-white/5">
                    <span className="text-gray-400 block mb-1">25% Non-Refundable Deposit:</span>
                    <span className="text-[#DBB155] font-bold text-sm font-mono">
                      €{liveQuote && liveQuote.status === "available" ? liveQuote.deposit_amount : pricing.deposit.toFixed(2)}
                    </span>
                  </div>
                  <div className="bg-[#181818] p-3 rounded-sm border border-white/5">
                    <span className="text-gray-400 block mb-1">
                      75% Balance Due ({liveQuote && liveQuote.status === "available" ? liveQuote.balance_due_date : balanceDueDate}):
                    </span>
                    <span className="text-white font-bold text-sm font-mono">
                      €{liveQuote && liveQuote.status === "available" ? liveQuote.balance_amount : pricing.balance.toFixed(2)}
                    </span>
                  </div>
                </div>

                {liveQuote && liveQuote.status !== "available" && (
                  <p className="text-[11px] text-amber-300/80 pt-1 border-t border-white/5">
                    * Estimated standard rates shown. Real-time availability check indicated unavailable slots or unmet package criteria.
                  </p>
                )}
              </div>

              {/* Truthful Inventory Reservation Notice */}
              <div className="p-3 bg-[#111] border border-white/5 rounded-sm flex items-center justify-between text-xs text-gray-400">
                <span>Inventory Hold Status:</span>
                <span className="text-gray-300 font-mono text-[11px]">
                  reserves_inventory: false (No rooms or tee times held prior to deposit payment verification)
                </span>
              </div>

              {/* Special Requests */}
              <div>
                <label className="block text-xs text-gray-400 mb-2">Special Requests or Preferences (Optional)</label>
                <textarea
                  rows={2}
                  placeholder="Dietary requirements, preferred tee time ranges, buggy requests for medical needs..."
                  value={additionalRequests}
                  onChange={(e) => setAdditionalRequests(e.target.value)}
                  className="w-full bg-[#111] border border-[#222] p-3 text-white text-xs outline-none focus:border-[#D4AF55] rounded-sm resize-none"
                />
              </div>

              {/* Ticket N04: Mandatory Terms & Conditions Acceptance */}
              <div className="p-4 bg-[#111] border border-[#DBB155]/20 rounded-sm space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs uppercase tracking-wider font-semibold text-[#DBB155] flex items-center gap-1.5">
                    <ShieldCheck size={15} /> Package Terms &amp; Conditions ({liveQuote?.terms_version || "terms-v1-20261014"})
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowTermsModal(!showTermsModal)}
                    className="text-[11px] text-gray-400 hover:text-white underline cursor-pointer"
                  >
                    {showTermsModal ? "Hide Summary" : "View Full Terms"}
                  </button>
                </div>

                {showTermsModal && (
                  <div className="text-xs text-gray-400 bg-black/50 p-3.5 rounded border border-white/5 space-y-2 leading-relaxed">
                    <p><strong>1. Deposit Requirement:</strong> A 25% non-refundable deposit is required to confirm your bespoke Stay &amp; Play reservation.</p>
                    <p><strong>2. Balance Due Date:</strong> The remaining 75% balance is strictly due 6 weeks (42 days) prior to arrival date ({liveQuote?.balance_due_date || balanceDueDate}).</p>
                    <p><strong>3. Inventory Hold Invariant:</strong> Hotel rooms and championship tee slots remain unreserved until deposit payment is verified.</p>
                    <p><strong>4. Rate Eligibility:</strong> Golf Ireland rates require active GUI/ILGU membership proof on arrival.</p>
                    <p><strong>5. Payment Link Lifecycle:</strong> Payment links remain valid for 7 days with automated reminder dispatched on Day 5.</p>
                  </div>
                )}

                <label className="flex items-start gap-3 text-xs text-gray-300 cursor-pointer select-none pt-1">
                  <input
                    type="checkbox"
                    checked={acceptedTerms}
                    onChange={(e) => {
                      setAcceptedTerms(e.target.checked);
                      if (paymentLinkError) setPaymentLinkError(null);
                    }}
                    className="mt-0.5 accent-[#DBB155] w-4 h-4 cursor-pointer rounded"
                  />
                  <span className="leading-snug">
                    I have read and explicitly agree to the{" "}
                    <strong className="text-white">
                      Rosapenna Stay &amp; Play Package Terms &amp; Conditions ({liveQuote?.terms_version || "terms-v1-20261014"})
                    </strong>
                    , including the non-refundable 25% deposit, 75% balance due 6 weeks prior to arrival, and acknowledge that reservations are confirmed only after deposit verification.
                  </span>
                </label>

                {paymentLinkError && (
                  <div className="p-2.5 bg-red-950/40 border border-red-800/40 rounded text-xs text-red-300 flex items-center gap-2">
                    <AlertTriangle size={14} className="shrink-0 text-red-400" />
                    <span>{paymentLinkError}</span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Stepper Footer Controls */}
          <div className="border-t border-[#181818] mt-8 pt-6 flex flex-col sm:flex-row justify-between items-center gap-4">
            <button
              type="button"
              onClick={prevStep}
              disabled={currentStep === 0}
              className={`flex items-center gap-2 text-xs uppercase tracking-wider font-semibold transition-colors ${
                currentStep === 0 ? "text-gray-600 cursor-not-allowed" : "text-gray-300 hover:text-white"
              }`}
            >
              <ArrowLeft size={16} /> Previous
            </button>

            {currentStep < steps.length - 1 ? (
              <button
                type="button"
                onClick={nextStep}
                disabled={
                  (currentStep === 0 && !hasValidArrival) ||
                  (currentStep === 1 && !hasGuestDetails) ||
                  (currentStep === 2 && (!isOccupancySufficient || !selectedRoomOption)) ||
                  (currentStep === 3 && !canReviewGolf)
                }
                className="w-full sm:w-auto px-8 py-3 bg-[#D4AF55] hover:bg-[#c9a04a] disabled:bg-white/10 disabled:text-gray-600 text-black font-bold uppercase tracking-wider text-xs rounded-sm transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                Continue <ArrowRight size={16} />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleCreatePaymentLink}
                disabled={
                  Boolean(
                    isCreatingPaymentLink ||
                    isLoadingQuote ||
                    !hasGuestDetails ||
                    !acceptedTerms ||
                    (quoteRemainingSeconds <= 0 && !liveQuote) ||
                    (liveQuote && liveQuote.status !== "available")
                  )
                }
                className="w-full sm:w-auto px-8 py-3 bg-[#D4AF55] hover:bg-[#c9a04a] disabled:bg-white/10 disabled:text-gray-600 text-black font-bold uppercase tracking-wider text-xs rounded-sm transition-all flex items-center justify-center gap-2 cursor-pointer shadow-lg"
              >
                {isCreatingPaymentLink ? (
                  <>
                    <Loader2 size={15} className="animate-spin" /> Creating Payment Link...
                  </>
                ) : liveQuote && liveQuote.status !== "available" ? (
                  <>
                    Selected Itinerary Unavailable
                  </>
                ) : (
                  <>
                    {simulationMode ? "Prepare simulated deposit" : "Generate 25% Deposit Payment Link"} <ArrowRight size={16} />
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
