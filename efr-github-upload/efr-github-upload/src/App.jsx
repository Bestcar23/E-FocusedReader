import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeftRight,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Edit3,
  GripVertical,
  Highlighter,
  Layers3,
  PenTool,
  RefreshCcw,
  RotateCcw,
  Save,
  X,
} from "lucide-react";

const SLOT_COUNT = 100;
const STORAGE_KEY = "efr_slots_v11";
const DRAWINGS_STORAGE_KEY = "efr_drawings_v1";
const GAS_WEB_APP_URL =
  "https://script.google.com/macros/s/AKfycbyyAxi2JqVVPmnd2dCI0Bpjc4_HcX4ztuoXcWzlnIz4QRaRMVAli6HKlY4sCMKjmYKwSQ/exec";
const TITLE_REGEX = /^([a-zA-Z0-9]+(?:[.-][a-zA-Z0-9]+)*)/;
const PEN_WIDTH = 3.5;
const HIGHLIGHTER_WIDTH = PEN_WIDTH * 12.25;

const TOOL_TYPES = {
  PEN: "pen",
  HIGHLIGHTER: "highlighter",
};

const INITIAL_SLOTS = Array.from({ length: SLOT_COUNT }, (_, i) => {
  if (i === 0) {
    return `1-1
Research on the universality of facial expressions suggests that the socialization of affect involves interactions between situational variables and a set of human expressive behaviors, including laughter and crying as well as bodily movements and postures. These behaviors for which a universal capacity exists are also without exception carried out in particular circumstances.`;
  }
  if (i === 1) {
    return `1-2
Last night, I was walking home alone. The streets were dark and silent. Suddenly, I heard a strange noise behind me. My heart began to beat faster. I turned around quickly, but there was nothing there.`;
  }
  return "";
});

const GROUP_COLOR_PALETTE = [
  {
    active: "bg-rose-500 text-white ring-2 ring-rose-200",
    inactive: "bg-rose-100 text-rose-700 hover:bg-rose-200",
  },
  {
    active: "bg-amber-500 text-white ring-2 ring-amber-200",
    inactive: "bg-amber-100 text-amber-700 hover:bg-amber-200",
  },
  {
    active: "bg-emerald-500 text-white ring-2 ring-emerald-200",
    inactive: "bg-emerald-100 text-emerald-700 hover:bg-emerald-200",
  },
  {
    active: "bg-sky-500 text-white ring-2 ring-sky-200",
    inactive: "bg-sky-100 text-sky-700 hover:bg-sky-200",
  },
  {
    active: "bg-violet-500 text-white ring-2 ring-violet-200",
    inactive: "bg-violet-100 text-violet-700 hover:bg-violet-200",
  },
  {
    active: "bg-fuchsia-500 text-white ring-2 ring-fuchsia-200",
    inactive: "bg-fuchsia-100 text-fuchsia-700 hover:bg-fuchsia-200",
  },
];

const VIEW_MODES = {
  FOCUS: "focus",
  FULL: "full",
  OVERVIEW: "overview",
};

const PEN_COLORS = [
  { value: "#dc2626", label: "빨강" },
  { value: "#2563eb", label: "파랑" },
  { value: "#16a34a", label: "녹색" },
  { value: "#7c3aed", label: "보라" },
  { value: "#111827", label: "검정" },
];

const HIGHLIGHTER_COLORS = [
  { value: "#facc15", label: "노랑", buttonClass: "border-yellow-500 bg-yellow-100 text-yellow-700" },
  { value: "#f472b6", label: "분홍색", buttonClass: "border-pink-500 bg-pink-100 text-pink-700" },
];

const FONT_OFFSET_OPTIONS = [-0.4, -0.2, 0, 0.2, 0.4];

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function normalizePossibleSheetId(value) {
  const raw = String(value ?? "").trim();
  if (!raw) return "";

  const directMatch = raw.match(TITLE_REGEX);
  if (directMatch && directMatch[1]) return directMatch[1];

  const parsedDate = new Date(raw);
  if (!Number.isNaN(parsedDate.getTime())) {
    return `${parsedDate.getMonth() + 1}-${parsedDate.getDate()}`;
  }

  return raw;
}

function splitIntoSentences(text) {
  if (!text.trim()) return [];

  let normalized = text
    .split(String.fromCharCode(13))
    .join("")
    .split(String.fromCharCode(10))
    .join(" ")
    .trim();

  while (normalized.includes("  ")) {
    normalized = normalized.split("  ").join(" ");
  }

  const sentences = [];
  let current = "";

  for (let i = 0; i < normalized.length; i += 1) {
    const char = normalized[i];
    const next = normalized[i + 1] ?? "";
    const prev = current[current.length - 1] ?? "";

    current += char;

    const isEndPunctuation = char === "." || char === "?" || char === "!";
    const isQuotedEnd =
      (char === '"' || char === "'" || char === "”" || char === "’") &&
      (prev === "." || prev === "?" || prev === "!");

    if ((isEndPunctuation || isQuotedEnd) && (next === " " || next === "")) {
      const trimmed = current.trim();
      if (trimmed) sentences.push(trimmed);
      current = "";
    }
  }

  const rest = current.trim();
  if (rest) sentences.push(rest);

  return sentences;
}

function parsePassage(rawText, slotIndex) {
  const trimmed = rawText.trim();

  if (!trimmed) {
    return {
      title: `Slot ${slotIndex + 1}`,
      bodyText: "",
      sentences: [],
    };
  }

  const lines = trimmed.split("\n");
  const firstLine = lines[0]?.trim() ?? "";
  const normalizedFirstLine = normalizePossibleSheetId(firstLine);
  const hasCompactTitle = Boolean(
    normalizedFirstLine && normalizedFirstLine.length <= 12
  );

  const title = hasCompactTitle ? normalizedFirstLine : `Slot ${slotIndex + 1}`;
  const bodyText = hasCompactTitle ? lines.slice(1).join(" ").trim() : trimmed;

  return {
    title,
    bodyText,
    sentences: splitIntoSentences(bodyText),
  };
}

function getSlotLabel(text, index) {
  const trimmed = text.trim();
  if (!trimmed) return String(index + 1);

  const firstLine = trimmed.split("\n")[0]?.trim() ?? "";
  const normalizedFirstLine = normalizePossibleSheetId(firstLine);

  if (normalizedFirstLine && normalizedFirstLine.length <= 10) {
    return normalizedFirstLine;
  }

  return String(index + 1);
}

function getSlotGroupKey(text, index) {
  const label = getSlotLabel(text, index);
  const match = String(label).match(/^([^-]+)/);
  return match ? match[1] : String(label);
}

function getSlotButtonColorClasses(text, index, isActive) {
  const trimmed = text.trim();

  if (!trimmed) {
    return isActive
      ? "bg-blue-500 text-white ring-2 ring-blue-300"
      : "bg-slate-800 text-slate-300 hover:bg-slate-700";
  }

  const groupKey = getSlotGroupKey(text, index);
  const numericKey = Number.parseInt(String(groupKey).replace(/\D/g, ""), 10);

  const paletteIndex = Number.isNaN(numericKey)
    ? Math.abs(
        Array.from(String(groupKey)).reduce(
          (acc, char) => acc + char.charCodeAt(0),
          0
        )
      ) % GROUP_COLOR_PALETTE.length
    : (Math.max(numericKey, 1) - 1) % GROUP_COLOR_PALETTE.length;

  const palette = GROUP_COLOR_PALETTE[paletteIndex];
  return isActive ? palette.active : palette.inactive;
}

function getNextViewMode(viewMode) {
  if (viewMode === VIEW_MODES.FOCUS) return VIEW_MODES.FULL;
  if (viewMode === VIEW_MODES.FULL) return VIEW_MODES.OVERVIEW;
  return VIEW_MODES.FOCUS;
}

function getViewModeTitle(viewMode) {
  if (viewMode === VIEW_MODES.FOCUS) return "기본 보기";
  if (viewMode === VIEW_MODES.FULL) return "전체 보기";
  return "전체 지문";
}

function getTypographyConfig(viewMode, viewportWidth, offset) {
  const safeWidth = Math.max(viewportWidth || 0, 320);
  const isMd = safeWidth >= 768;
  const isXl = safeWidth >= 1280;

  if (viewMode === VIEW_MODES.FOCUS) {
    const baseFont = isXl ? 3.8 : isMd ? 3.2 : 2.65;
    const nextFont = isXl ? 2.6 : isMd ? 2.05 : 1.55;
    const maxWidth = Math.min(safeWidth - 32, 1260 + offset * 180);

    return {
      containerMaxWidth: Math.max(820, maxWidth),
      currentFontSize: `${baseFont + offset}rem`,
      nextFontSize: `${Math.max(1.2, nextFont + offset * 0.7)}rem`,
      lineHeight: 1.2,
    };
  }

  if (viewMode === VIEW_MODES.FULL) {
    const baseFont = isXl ? 2.95 : isMd ? 2.45 : 2;
    const maxWidthBase = isXl ? 1180 : isMd ? 1080 : 1140;
    const adjustedWidth = Math.min(safeWidth - 32, maxWidthBase + offset * 260);

    return {
      containerMaxWidth: Math.max(860, adjustedWidth),
      currentFontSize: `${Math.max(1.4, baseFont + offset)}rem`,
      lineHeight: 1.2,
    };
  }

  const overviewFont = isXl ? 1.8 : isMd ? 1.45 : 1.25;
  const overviewWidth = Math.min(safeWidth - 32, 1320 + offset * 240);

  return {
    containerMaxWidth: Math.max(980, overviewWidth),
    currentFontSize: `${Math.max(1, overviewFont + offset * 0.55)}rem`,
    lineHeight: 1.75,
  };
}

function getAbsolutePoint(point, width, height) {
  return {
    x: point.x * width,
    y: point.y * height,
  };
}

function drawStroke(ctx, stroke, width, height) {
  if (!stroke?.points?.length) return;

  ctx.save();
  ctx.strokeStyle = stroke.color;
  ctx.fillStyle = stroke.color;
  ctx.lineWidth = stroke.width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.globalAlpha = stroke.opacity ?? 1;

  if (stroke.points.length === 1) {
    const point = getAbsolutePoint(stroke.points[0], width, height);
    ctx.beginPath();
    ctx.arc(point.x, point.y, stroke.width / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  ctx.beginPath();
  const first = getAbsolutePoint(stroke.points[0], width, height);
  ctx.moveTo(first.x, first.y);

  stroke.points.slice(1).forEach((point) => {
    const absolute = getAbsolutePoint(point, width, height);
    ctx.lineTo(absolute.x, absolute.y);
  });

  ctx.stroke();
  ctx.restore();
}

export default function App() {
  const [slots, setSlots] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (!saved) return INITIAL_SLOTS;

      const parsed = JSON.parse(saved);
      if (!Array.isArray(parsed)) return INITIAL_SLOTS;

      if (parsed.length < SLOT_COUNT) {
        return [...parsed, ...Array(SLOT_COUNT - parsed.length).fill("")];
      }

      return parsed.slice(0, SLOT_COUNT);
    } catch {
      return INITIAL_SLOTS;
    }
  });

  const [drawings, setDrawings] = useState(() => {
    try {
      const saved = localStorage.getItem(DRAWINGS_STORAGE_KEY);
      if (!saved) return {};
      const parsed = JSON.parse(saved);
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      return {};
    }
  });

  const [activeSlot, setActiveSlot] = useState(0);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [viewMode, setViewMode] = useState(VIEW_MODES.FOCUS);
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [tempText, setTempText] = useState("");
  const [controllerPos, setControllerPos] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [isLoadingSheet, setIsLoadingSheet] = useState(false);
  const [sheetError, setSheetError] = useState("");
  const [lastSyncedAt, setLastSyncedAt] = useState("");
  const [isPenEnabled, setIsPenEnabled] = useState(false);
  const [drawTool, setDrawTool] = useState(TOOL_TYPES.PEN);
  const [penColor, setPenColor] = useState("#111827");
  const [highlighterColorIndex, setHighlighterColorIndex] = useState(0);
  const [selectedSentenceMap, setSelectedSentenceMap] = useState({});
  const [annotationSize, setAnnotationSize] = useState({ width: 0, height: 0 });
  const [annotationMenuMode, setAnnotationMenuMode] = useState("right-vertical");
  const [scrollMetrics, setScrollMetrics] = useState({ topRatio: 0, thumbRatio: 0.2 });
  const [viewportWidth, setViewportWidth] = useState(
    typeof window !== "undefined" ? window.innerWidth : 1280
  );
  const [fontOffsets, setFontOffsets] = useState({
    [VIEW_MODES.FOCUS]: 0,
    [VIEW_MODES.FULL]: 0,
    [VIEW_MODES.OVERVIEW]: 0,
  });

  const dragOffsetRef = useRef({ x: 0, y: 0 });
  const sentenceRefs = useRef([]);
  const focusTopRef = useRef(null);
  const annotationHostRef = useRef(null);
  const annotationCanvasRef = useRef(null);
  const mainScrollRef = useRef(null);
  const currentTypography = getTypographyConfig(
    viewMode,
    viewportWidth,
    fontOffsets[viewMode] ?? 0
  );
  const currentHighlighter = HIGHLIGHTER_COLORS[highlighterColorIndex] ?? HIGHLIGHTER_COLORS[0];
  const isDrawingRef = useRef(false);
  const activeStrokeRef = useRef(null);

  const { title, bodyText, sentences } = useMemo(
    () => parsePassage(slots[activeSlot] ?? "", activeSlot),
    [slots, activeSlot]
  );

  const hasSentences = sentences.length > 0;
  const selectionKey = `${activeSlot}`;
  const selectedSentenceIndices = selectedSentenceMap[selectionKey] ?? [];
  const selectedSentenceSet = useMemo(
    () => new Set(selectedSentenceIndices),
    [selectedSentenceIndices]
  );
  const annotationKey = `${activeSlot}-${viewMode}`;
  const activeStrokes = drawings[annotationKey] ?? [];

  const fetchSheetData = useCallback(async () => {
    if (!GAS_WEB_APP_URL) {
      setSheetError("Apps Script URL이 설정되지 않았습니다.");
      return;
    }

    setIsLoadingSheet(true);
    setSheetError("");

    try {
      const response = await fetch(GAS_WEB_APP_URL, {
        method: "GET",
        headers: { Accept: "application/json" },
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = await response.json();
      const items = Array.isArray(data?.items) ? data.items : [];

      if (items.length === 0) {
        throw new Error("불러온 지문이 없습니다.");
      }

      const nextSlots = Array(SLOT_COUNT).fill("");

      items.slice(0, SLOT_COUNT).forEach((item, index) => {
        const id = normalizePossibleSheetId(item?.id ?? "");
        const text = String(item?.text ?? "").trim();
        nextSlots[index] = id ? `${id}\n${text}`.trim() : text;
      });

      setSlots(nextSlots);
      setActiveSlot(0);
      setCurrentIndex(0);
      setViewMode(VIEW_MODES.FOCUS);
      setLastSyncedAt(new Date().toLocaleString());
    } catch (error) {
      setSheetError(
        error instanceof Error
          ? error.message
          : "시트 연동 중 오류가 발생했습니다."
      );
    } finally {
      setIsLoadingSheet(false);
    }
  }, []);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(slots));
  }, [slots]);

  useEffect(() => {
    localStorage.setItem(DRAWINGS_STORAGE_KEY, JSON.stringify(drawings));
  }, [drawings]);

  useEffect(() => {
    if (!GAS_WEB_APP_URL) return;
    fetchSheetData();
  }, [fetchSheetData]);

  useEffect(() => {
    const setInitialPosition = () => {
      setViewportWidth(window.innerWidth);
      setControllerPos({
        x: Math.max(window.innerWidth - 320, 16),
        y: Math.max(window.innerHeight - 90, 16),
      });
    };

    setInitialPosition();
    window.addEventListener("resize", setInitialPosition);
    return () => window.removeEventListener("resize", setInitialPosition);
  }, []);

  useEffect(() => {
    if (viewMode === VIEW_MODES.FULL) {
      sentenceRefs.current[currentIndex]?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }
  }, [currentIndex, viewMode, activeSlot]);

  useEffect(() => {
    if (viewMode === VIEW_MODES.FOCUS) {
      focusTopRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }
  }, [currentIndex, activeSlot, viewMode]);

  useEffect(() => {
    if (!annotationHostRef.current) return;

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const { width, height } = entry.contentRect;
      setAnnotationSize({ width, height });
    });

    observer.observe(annotationHostRef.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const element = mainScrollRef.current;
    if (!element) return;

    const updateScrollMetrics = () => {
      const { scrollTop, scrollHeight, clientHeight } = element;
      const maxScroll = Math.max(scrollHeight - clientHeight, 1);
      const topRatio = scrollTop / maxScroll;
      const thumbRatio = Math.min(
        Math.max(clientHeight / Math.max(scrollHeight, 1), 0.12),
        0.85
      );
      setScrollMetrics({ topRatio, thumbRatio });
    };

    updateScrollMetrics();
    element.addEventListener("scroll", updateScrollMetrics, { passive: true });
    window.addEventListener("resize", updateScrollMetrics);

    return () => {
      element.removeEventListener("scroll", updateScrollMetrics);
      window.removeEventListener("resize", updateScrollMetrics);
    };
  }, [activeSlot, viewMode, slots]);

  useEffect(() => {
    const canvas = annotationCanvasRef.current;
    if (!canvas || annotationSize.width === 0 || annotationSize.height === 0) return;

    const pixelRatio = window.devicePixelRatio || 1;
    canvas.width = Math.floor(annotationSize.width * pixelRatio);
    canvas.height = Math.floor(annotationSize.height * pixelRatio);
    canvas.style.width = `${annotationSize.width}px`;
    canvas.style.height = `${annotationSize.height}px`;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    ctx.clearRect(0, 0, annotationSize.width, annotationSize.height);

    activeStrokes.forEach((stroke) => {
      drawStroke(ctx, stroke, annotationSize.width, annotationSize.height);
    });
  }, [annotationSize, activeStrokes, annotationKey]);

  const goPrev = useCallback(() => {
    setCurrentIndex((prev) => Math.max(prev - 1, 0));
  }, []);

  const goNext = useCallback(() => {
    setCurrentIndex((prev) =>
      Math.min(prev + 1, Math.max(sentences.length - 1, 0))
    );
  }, [sentences.length]);

  const cycleViewMode = useCallback(() => {
    setViewMode((prev) => {
      const nextMode = getNextViewMode(prev);

      if (prev === VIEW_MODES.FOCUS && nextMode === VIEW_MODES.FULL) {
        setCurrentIndex(0);
      }

      return nextMode;
    });
  }, []);

  const toggleSentenceSelection = useCallback(
    (index) => {
      setSelectedSentenceMap((prev) => {
        const current = new Set(prev[selectionKey] ?? []);

        if (current.has(index)) {
          current.delete(index);
        } else {
          current.add(index);
        }

        return {
          ...prev,
          [selectionKey]: Array.from(current).sort((a, b) => a - b),
        };
      });
    },
    [selectionKey]
  );

  const openEditor = useCallback(() => {
    setTempText(slots[activeSlot] ?? "");
    setIsEditorOpen(true);
  }, [slots, activeSlot]);

  const saveText = useCallback(() => {
    setSlots((prev) => {
      const next = [...prev];
      next[activeSlot] = tempText;
      return next;
    });
    setCurrentIndex(0);
    setViewMode(VIEW_MODES.FOCUS);
    setIsEditorOpen(false);
  }, [activeSlot, tempText]);

  const changeSlot = useCallback((index) => {
    setActiveSlot(index);
    setCurrentIndex(0);
    setViewMode(VIEW_MODES.FOCUS);
  }, []);

  const handleDragStart = useCallback(
    (event) => {
      const point = "touches" in event ? event.touches[0] : event;
      dragOffsetRef.current = {
        x: point.clientX - controllerPos.x,
        y: point.clientY - controllerPos.y,
      };
      setIsDragging(true);
    },
    [controllerPos]
  );

  useEffect(() => {
    if (!isDragging) return;

    const handleMove = (event) => {
      const point = "touches" in event ? event.touches[0] : event;
      const nextX = clamp(
        point.clientX - dragOffsetRef.current.x,
        8,
        window.innerWidth - 40
      );
      const nextY = clamp(
        point.clientY - dragOffsetRef.current.y,
        8,
        window.innerHeight - 72
      );
      setControllerPos({ x: nextX, y: nextY });
    };

    const handleEnd = () => setIsDragging(false);

    window.addEventListener("mousemove", handleMove, { passive: true });
    window.addEventListener("mouseup", handleEnd);
    window.addEventListener("touchmove", handleMove, { passive: true });
    window.addEventListener("touchend", handleEnd);

    return () => {
      window.removeEventListener("mousemove", handleMove);
      window.removeEventListener("mouseup", handleEnd);
      window.removeEventListener("touchmove", handleMove);
      window.removeEventListener("touchend", handleEnd);
    };
  }, [isDragging]);

  const getRelativePointFromEvent = useCallback((event) => {
    const canvas = annotationCanvasRef.current;
    if (!canvas) return { x: 0, y: 0 };

    const rect = canvas.getBoundingClientRect();
    const x = clamp(event.clientX - rect.left, 0, rect.width);
    const y = clamp(event.clientY - rect.top, 0, rect.height);

    return {
      x: rect.width === 0 ? 0 : x / rect.width,
      y: rect.height === 0 ? 0 : y / rect.height,
    };
  }, []);

  const drawStrokeSegment = useCallback(
    (stroke) => {
      const canvas = annotationCanvasRef.current;
      if (!canvas || annotationSize.width === 0 || annotationSize.height === 0) return;

      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      drawStroke(ctx, stroke, annotationSize.width, annotationSize.height);
    },
    [annotationSize]
  );

  const handleCanvasPointerDown = useCallback(
    (event) => {
      if (!isPenEnabled) return;

      event.preventDefault();
      const canvas = annotationCanvasRef.current;
      if (!canvas) return;

      const point = getRelativePointFromEvent(event);
      const stroke = {
        color: drawTool === TOOL_TYPES.HIGHLIGHTER ? currentHighlighter.value : penColor,
        width: drawTool === TOOL_TYPES.HIGHLIGHTER ? HIGHLIGHTER_WIDTH : PEN_WIDTH,
        opacity: drawTool === TOOL_TYPES.HIGHLIGHTER ? 0.35 : 1,
        tool: drawTool,
        points: [point],
      };

      activeStrokeRef.current = stroke;
      isDrawingRef.current = true;
      canvas.setPointerCapture(event.pointerId);
      drawStrokeSegment(stroke);
    },
    [currentHighlighter.value, drawStrokeSegment, drawTool, getRelativePointFromEvent, isPenEnabled, penColor]
  );

  const handleCanvasPointerMove = useCallback(
    (event) => {
      if (!isPenEnabled || !isDrawingRef.current || !activeStrokeRef.current) return;

      event.preventDefault();
      const point = getRelativePointFromEvent(event);
      activeStrokeRef.current.points.push(point);
      drawStrokeSegment(activeStrokeRef.current);
    },
    [drawStrokeSegment, getRelativePointFromEvent, isPenEnabled]
  );

  const finishStroke = useCallback(
    (event) => {
      if (!isDrawingRef.current || !activeStrokeRef.current) return;

      if (
        event?.pointerId != null &&
        annotationCanvasRef.current?.hasPointerCapture(event.pointerId)
      ) {
        annotationCanvasRef.current.releasePointerCapture(event.pointerId);
      }

      const completed = activeStrokeRef.current;
      isDrawingRef.current = false;
      activeStrokeRef.current = null;

      setDrawings((prev) => ({
        ...prev,
        [annotationKey]: [...(prev[annotationKey] ?? []), completed],
      }));
    },
    [annotationKey]
  );

  const clearActiveDrawing = useCallback(() => {
    setDrawings((prev) => ({
      ...prev,
      [annotationKey]: [],
    }));
  }, [annotationKey]);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (isEditorOpen) return;

      if (event.key === "ArrowRight" || event.key === " ") {
        event.preventDefault();
        goNext();
      }

      if (event.key === "ArrowLeft") {
        event.preventDefault();
        goPrev();
      }

      if (event.key.toLowerCase() === "v") {
        event.preventDefault();
        cycleViewMode();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [goNext, goPrev, cycleViewMode, isEditorOpen]);

  const currentSentence = hasSentences ? sentences[currentIndex] : "";
  const nextSentence =
    hasSentences && currentIndex < sentences.length - 1
      ? sentences[currentIndex + 1]
      : "";

  return (
    <div className="h-screen w-full overflow-hidden bg-white font-sans text-slate-900">
      <div className="flex h-full flex-col">
        <nav className="z-20 flex shrink-0 items-center justify-between gap-3 bg-slate-950 px-2 py-2 text-white shadow-lg">
          <div className="no-scrollbar flex items-center gap-1 overflow-x-auto">
            {slots.map((slotText, index) => {
              const active = index === activeSlot;

              return (
                <button
                  key={index}
                  onClick={() => changeSlot(index)}
                  className={`min-w-[46px] rounded-xl px-3 py-2 text-xs font-black transition ${getSlotButtonColorClasses(
                    slotText,
                    index,
                    active
                  )}`}
                >
                  {getSlotLabel(slotText, index)}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={fetchSheetData}
              disabled={isLoadingSheet}
              className="flex shrink-0 items-center gap-2 rounded-2xl border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-bold text-white transition hover:bg-slate-800 disabled:opacity-50"
            >
              <RefreshCcw
                size={16}
                className={isLoadingSheet ? "animate-spin" : ""}
              />
              시트 동기화
            </button>

            <button
              onClick={openEditor}
              className="flex shrink-0 items-center gap-2 rounded-2xl bg-slate-800 px-4 py-2 text-sm font-bold text-white transition hover:bg-blue-600"
            >
              <Edit3 size={16} /> 편집
            </button>
          </div>
        </nav>

        <header className="flex shrink-0 items-center justify-between border-b border-slate-100 bg-white px-5 py-4 md:px-10">
          <div className="flex min-w-0 items-center gap-3">
            <span className="text-xl font-black text-blue-600 md:text-2xl">№</span>
            <h1 className="truncate text-2xl font-black tracking-tight text-slate-900 md:text-3xl">
              {title}
            </h1>

            <div className="ml-[2cm] hidden items-center gap-1 rounded-2xl border border-slate-200 bg-white px-2 py-1 shadow-sm md:flex">
              <span className="mr-1 rounded-xl bg-slate-100 px-2 py-1 text-[11px] font-black text-slate-600">
                A
              </span>
              {FONT_OFFSET_OPTIONS.map((offset) => {
                const isSelected = (fontOffsets[viewMode] ?? 0) === offset;
                const label =
                  offset === 0 ? "기본" : `${offset > 0 ? "+" : ""}${offset.toFixed(1)}`;

                return (
                  <button
                    key={offset}
                    onClick={() =>
                      setFontOffsets((prev) => ({
                        ...prev,
                        [viewMode]: offset,
                      }))
                    }
                    className={`min-w-[46px] rounded-xl px-2.5 py-1.5 text-xs font-black transition ${
                      isSelected
                        ? "bg-blue-600 text-white"
                        : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                    }`}
                    title={`${getViewModeTitle(viewMode)} 글자 크기 ${label}`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="hidden text-right md:block">
              <div className="text-xs font-bold text-slate-500">
                {sheetError
                  ? `시트 연동 오류: ${sheetError}`
                  : lastSyncedAt
                    ? `최근 동기화: ${lastSyncedAt}`
                    : "로컬 저장본 사용 중"}
              </div>
            </div>

            <div className="rounded-2xl bg-blue-50 px-4 py-2 text-lg font-black text-blue-700 md:text-xl">
              {hasSentences ? `${currentIndex + 1} / ${sentences.length}` : "0 / 0"}
            </div>
          </div>
        </header>

        <main
          ref={mainScrollRef}
          className="flex-1 overflow-y-auto px-4 pb-[22vh] pt-4 md:px-10 lg:px-20 xl:px-28 2xl:px-36"
        >
          <div
            ref={annotationHostRef}
            className="relative mx-auto min-h-full w-[calc(100%+48px)] -ml-6 -mr-6 md:w-[calc(100%+72px)] md:-ml-9 md:-mr-9"
          >
            {!hasSentences ? (
              <div className="flex h-full min-h-[60vh] flex-col items-center justify-center gap-4 text-slate-300">
                <BookOpen size={64} strokeWidth={1.3} />
                <p className="text-center text-xl font-bold">지문을 입력해 주세요.</p>
                <p className="text-center text-sm text-slate-400">
                  첫 줄에 1-1, 2.3, 18. 같은 번호를 쓰면 제목과 슬롯 버튼에 자동 반영됩니다.
                </p>
                <p className="text-center text-xs text-slate-400">
                  Google Apps Script URL을 연결하면 시트의 A열 번호, B열 지문이 자동으로 들어옵니다.
                </p>
              </div>
            ) : viewMode === VIEW_MODES.OVERVIEW ? (
              <div
                className="mx-auto rounded-[2rem] bg-white/90 px-7 py-7 text-justify font-semibold shadow-sm ring-1 ring-slate-100 md:px-10 md:py-9"
                style={{
                  maxWidth: `${currentTypography.containerMaxWidth}px`,
                  fontSize: currentTypography.currentFontSize,
                  lineHeight: currentTypography.lineHeight,
                }}
              >
                {sentences.map((sentence, index) => {
                  const isSelected = selectedSentenceSet.has(index);

                  return (
                    <span
                      key={index}
                      onClick={() => toggleSentenceSelection(index)}
                      className={`cursor-pointer rounded-lg px-1 py-0.5 transition ${
                        isSelected ? "text-violet-700" : "text-slate-800"
                      }`}
                    >
                      {sentence}{" "}
                    </span>
                  );
                })}
              </div>
            ) : viewMode === VIEW_MODES.FULL ? (
              <div
                className="mx-auto text-justify font-bold"
                style={{
                  maxWidth: `${currentTypography.containerMaxWidth}px`,
                  fontSize: currentTypography.currentFontSize,
                  lineHeight: currentTypography.lineHeight,
                }}
              >
                {sentences.map((sentence, index) => {
                  const isCurrent = index === currentIndex;
                  const isSelected = selectedSentenceSet.has(index);

                  let sentenceClass =
                    "cursor-pointer scroll-mt-[12vh] rounded-xl px-1 py-1 transition ";

                  if (isSelected) {
                    sentenceClass += "text-violet-700 opacity-100";
                  } else if (isCurrent) {
                    sentenceClass += "text-slate-950 opacity-100";
                  } else {
                    sentenceClass += "text-slate-300 opacity-60";
                  }

                  return (
                    <span
                      key={index}
                      ref={(el) => {
                        sentenceRefs.current[index] = el;
                      }}
                      onClick={() => {
                        setCurrentIndex(index);
                        toggleSentenceSelection(index);
                      }}
                      className={sentenceClass}
                    >
                      {sentence}{" "}
                    </span>
                  );
                })}
              </div>
            ) : (
              <div
                ref={focusTopRef}
                className="mx-auto flex w-full flex-col gap-6 md:gap-8"
                style={{ maxWidth: `${currentTypography.containerMaxWidth}px` }}
              >
                <div className="rounded-[2rem] bg-white px-6 py-6 text-justify shadow-xl ring-1 ring-slate-100 md:px-8 md:py-8 xl:px-10 xl:py-10">
                  <p
                    className="font-black text-slate-900"
                    style={{
                      fontSize: currentTypography.currentFontSize,
                      lineHeight: currentTypography.lineHeight,
                    }}
                  >
                    {currentSentence}
                  </p>
                </div>

                {nextSentence ? (
                  <div className="rounded-[2rem] px-6 py-5 text-justify text-slate-300 md:px-8 xl:px-10">
                    <p
                      className="font-bold"
                      style={{
                        fontSize:
                          currentTypography.nextFontSize || currentTypography.currentFontSize,
                        lineHeight: currentTypography.lineHeight,
                      }}
                    >
                      {nextSentence}
                    </p>
                  </div>
                ) : null}
              </div>
            )}

            {hasSentences ? (
              <>
                <canvas
                  ref={annotationCanvasRef}
                  onPointerDown={handleCanvasPointerDown}
                  onPointerMove={handleCanvasPointerMove}
                  onPointerUp={finishStroke}
                  onPointerCancel={finishStroke}
                  className={`absolute inset-0 z-10 ${
                    isPenEnabled ? "pointer-events-auto" : "pointer-events-none"
                  }`}
                  style={{ touchAction: isPenEnabled ? "none" : "auto" }}
                />

                <div className="fixed left-2 top-28 bottom-24 z-20 flex w-3 items-center justify-center">
                  <div className="relative h-full w-1.5 rounded-full bg-slate-200/90">
                    <div
                      className="absolute left-0 w-1.5 rounded-full bg-blue-500 shadow-sm"
                      style={{
                        height: `${scrollMetrics.thumbRatio * 100}%`,
                        top: `${scrollMetrics.topRatio * (1 - scrollMetrics.thumbRatio) * 100}%`,
                      }}
                    />
                  </div>
                </div>

                <div
                  className={`fixed z-30 border border-slate-200 bg-white/95 p-2 shadow-xl backdrop-blur ${
                    annotationMenuMode === "right-vertical"
                      ? "right-4 top-28 flex flex-col items-center gap-2 rounded-[1.5rem]"
                      : "left-1/2 top-[92px] flex -translate-x-1/2 flex-row items-center gap-2 rounded-[1.5rem]"
                  }`}
                >
                  <button
                    onClick={() =>
                      setAnnotationMenuMode((prev) =>
                        prev === "right-vertical" ? "right-horizontal" : "right-vertical"
                      )
                    }
                    className="flex h-11 w-11 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-700 shadow-md transition hover:bg-slate-50"
                    title="메뉴 위치 변경"
                    aria-label="메뉴 위치 변경"
                  >
                    <ArrowLeftRight size={18} />
                  </button>

                  <button
                    onClick={() => {
                      if (isPenEnabled && drawTool === TOOL_TYPES.PEN) {
                        setIsPenEnabled(false);
                      } else {
                        setDrawTool(TOOL_TYPES.PEN);
                        setIsPenEnabled(true);
                      }
                    }}
                    className={`flex h-11 w-11 items-center justify-center rounded-2xl border shadow-md transition ${
                      isPenEnabled && drawTool === TOOL_TYPES.PEN
                        ? "border-slate-900 bg-slate-900 text-white"
                        : "border-slate-200 bg-white text-slate-700"
                    }`}
                    title="펜"
                    aria-label="펜"
                  >
                    <PenTool size={18} />
                  </button>

                  <button
                    onClick={() => {
                      if (!isPenEnabled || drawTool !== TOOL_TYPES.HIGHLIGHTER) {
                        setDrawTool(TOOL_TYPES.HIGHLIGHTER);
                        setHighlighterColorIndex(0);
                        setIsPenEnabled(true);
                      } else if (highlighterColorIndex === 0) {
                        setHighlighterColorIndex(1);
                      } else {
                        setIsPenEnabled(false);
                        setHighlighterColorIndex(0);
                      }
                    }}
                    className={`flex h-11 w-11 items-center justify-center rounded-2xl border shadow-md transition ${
                      isPenEnabled && drawTool === TOOL_TYPES.HIGHLIGHTER
                        ? currentHighlighter.buttonClass
                        : "border-slate-200 bg-white text-slate-700"
                    }`}
                    title={`형광펜 (${currentHighlighter.label})`}
                    aria-label={`형광펜 (${currentHighlighter.label})`}
                  >
                    <Highlighter size={18} />
                  </button>

                  {PEN_COLORS.map((color) => (
                    <button
                      key={color.value}
                      onClick={() => {
                        setDrawTool(TOOL_TYPES.PEN);
                        setPenColor(color.value);
                        setIsPenEnabled(true);
                      }}
                      className={`h-10 w-10 rounded-2xl border-2 shadow-md transition ${
                        drawTool === TOOL_TYPES.PEN && penColor === color.value
                          ? "border-slate-900 scale-105"
                          : "border-white"
                      }`}
                      style={{ backgroundColor: color.value }}
                      title={color.label}
                      aria-label={color.label}
                    />
                  ))}

                  <button
                    onClick={clearActiveDrawing}
                    className="flex h-11 w-11 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-700 shadow-lg transition hover:bg-slate-50"
                    title="현재 필기 지우기"
                    aria-label="현재 필기 지우기"
                  >
                    <RotateCcw size={18} />
                  </button>
                </div>
              </>
            ) : null}
          </div>
        </main>

        <div
          style={{ left: `${controllerPos.x}px`, top: `${controllerPos.y}px` }}
          className={`fixed z-40 flex items-center gap-1 rounded-2xl border border-slate-200 bg-white/95 p-1.5 shadow-xl backdrop-blur ${
            isDragging ? "ring-2 ring-blue-400" : ""
          }`}
        >
          <button
            onMouseDown={handleDragStart}
            onTouchStart={handleDragStart}
            className="cursor-move rounded-xl border-r border-slate-100 px-2 py-2 text-slate-400 transition hover:text-slate-600"
            aria-label="컨트롤러 이동"
          >
            <GripVertical size={18} />
          </button>

          <button
            onClick={goPrev}
            disabled={currentIndex === 0 || !hasSentences}
            className="rounded-xl bg-slate-100 p-2.5 text-slate-700 transition hover:bg-slate-200 disabled:opacity-30"
            aria-label="이전 문장"
          >
            <ChevronLeft size={22} strokeWidth={3} />
          </button>

          <button
            onClick={cycleViewMode}
            disabled={!hasSentences}
            className={`rounded-xl p-2.5 transition disabled:opacity-30 ${
              viewMode === VIEW_MODES.FOCUS
                ? "bg-blue-600 text-white"
                : viewMode === VIEW_MODES.FULL
                  ? "bg-slate-800 text-white"
                  : "bg-indigo-600 text-white"
            }`}
            aria-label={getViewModeTitle(viewMode)}
            title={getViewModeTitle(viewMode)}
          >
            <Layers3 size={22} />
          </button>

          <button
            onClick={goNext}
            disabled={!hasSentences || currentIndex >= sentences.length - 1}
            className="rounded-xl bg-blue-600 p-2.5 text-white transition hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-400"
            aria-label="다음 문장"
          >
            <ChevronRight size={22} strokeWidth={3} />
          </button>
        </div>

        {isEditorOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4 backdrop-blur-sm">
            <div className="flex max-h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-[2rem] bg-white shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5 md:px-8">
                <h2 className="flex items-center gap-3 text-xl font-black text-slate-800 md:text-2xl">
                  <Edit3 className="text-blue-600" size={22} /> 슬롯 {activeSlot + 1} 편집
                </h2>
                <button
                  onClick={() => setIsEditorOpen(false)}
                  className="rounded-full p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                  aria-label="편집 닫기"
                >
                  <X size={24} />
                </button>
              </div>

              <div className="flex-1 bg-slate-50/50 p-4 md:p-6">
                <textarea
                  value={tempText}
                  onChange={(event) => setTempText(event.target.value)}
                  placeholder="지문을 입력하세요. 첫 줄에 번호(예: 1-1)를 적으면 제목과 슬롯 라벨에 자동 반영됩니다."
                  className="h-full min-h-[50vh] w-full resize-none rounded-[1.5rem] border-2 border-white bg-white p-5 text-lg font-medium leading-8 text-slate-800 shadow-inner outline-none transition focus:border-blue-500 md:p-6 md:text-xl"
                />
              </div>

              <div className="flex items-center justify-end border-t border-slate-100 bg-slate-50 px-6 py-5 md:px-8">
                <button
                  onClick={saveText}
                  className="flex items-center gap-2 rounded-2xl bg-blue-600 px-6 py-3 text-base font-black text-white shadow-lg transition hover:bg-blue-700 md:px-10"
                >
                  <Save size={20} /> 저장 및 적용
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="pointer-events-none fixed bottom-2 left-4 z-30 text-xs font-medium text-slate-400 md:text-sm">
        © 2026 Kevin Choi. All rights reserved.
      </div>

      <style>{`
        .no-scrollbar::-webkit-scrollbar {
          display: none;
        }
        .no-scrollbar {
          -ms-overflow-style: none;
          scrollbar-width: none;
        }
        html, body, #root {
          margin: 0;
          width: 100%;
          height: 100%;
          overflow: hidden;
          background: white;
        }
        body {
          user-select: none;
        }
      `}</style>
    </div>
  );
}
