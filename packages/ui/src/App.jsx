import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MotionConfig } from "motion/react";
import {
  buildGradeSnapshot,
  buildSemesterTrend,
  calculateExactGpa,
  createDemoBundle,
  createDemoEarlyGrades,
  diffGradeSnapshots,
  mergeSnapshotPreservingEarly,
  predictHonors,
  syncCtdtBlocksWithGrades,
} from "@bksc/core";
import "./styles/fonts.css";
import "./styles/tokens.css";
import { AnimatedPanel } from "./components/MotionPrimitives.jsx";
import { LoginView } from "./components/LoginView.jsx";
import { TabsNav } from "./components/TabsNav.jsx";
import {
  IconExpand,
  IconLogout,
  IconMoon,
  IconRefresh,
  IconSun,
} from "./components/Icons.jsx";
import { OverviewTab } from "./views/OverviewTab.jsx";
import { SimulatorTab } from "./views/SimulatorTab.jsx";
import { TranscriptTab } from "./views/TranscriptTab.jsx";

const TABS = [
  { id: "overview", label: "Tổng quan" },
  { id: "simulator", label: "Thử tính điểm" },
  { id: "transcript", label: "Bảng điểm" },
];

function getSystemScheme() {
  if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  return "light";
}

function readStoredScheme() {
  try {
    const val = localStorage.getItem("color-scheme");
    return val === "light" || val === "dark" ? val : null;
  } catch {
    return null;
  }
}

function applySchemeMeta(stored) {
  const content = stored ?? "light dark";
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) meta.setAttribute("content", content);
  const root = document.documentElement;
  if (stored) root.setAttribute("data-theme", stored);
  else root.removeAttribute("data-theme");
}

function normalizeSem5Local(code) {
  const raw = String(code || "").trim().toUpperCase();
  if (/^\d{5}$/.test(raw)) return raw;
  if (/^\d{3}$/.test(raw)) return `20${raw}`;
  return "";
}

function flattenEarlyGradesBySem(bySem) {
  const seen = new Set();
  const list = [];
  for (const semList of Object.values(bySem || {})) {
    for (const eg of Array.isArray(semList) ? semList : []) {
      const code = String(eg?.maMonHoc || "").trim().toUpperCase();
      const sem5 = normalizeSem5Local(eg?.maHocKy);
      const key = `${sem5}_${code}`;
      if (!code || seen.has(key)) continue;
      seen.add(key);
      list.push(eg);
    }
  }
  return list;
}

export function App({ dataSource, variant = "web" }) {
  const [bundle, setBundle] = useState(null);
  const [isDemoMode, setIsDemoMode] = useState(false);
  const [initializing, setInitializing] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState("overview");

  const [earlyGradesBySem, setEarlyGradesBySem] = useState({});
  const earlyGradesBySemRef = useRef({});
  const [loadedEarlySemester, setLoadedEarlySemester] = useState(null);
  const [earlyLoading, setEarlyLoading] = useState(false);
  const [earlyError, setEarlyError] = useState("");
  const [mergeEarlyEnabled, setMergeEarlyEnabled] = useState(false);
  const [projectedSemesters, setProjectedSemesters] = useState([]);
  const [updatedCourseKeys, setUpdatedCourseKeys] = useState([]);
  const updatedCourseKeysRef = useRef([]);
  const isDemoModeRef = useRef(false);
  const sessionEpochRef = useRef(0);
  const ackEpochRef = useRef(0);

  const earlyGrades = useMemo(
    () => flattenEarlyGradesBySem(earlyGradesBySem),
    [earlyGradesBySem]
  );

  const applyUpdatedKeys = useCallback((nextKeys) => {
    updatedCourseKeysRef.current = nextKeys;
    setUpdatedCourseKeys(nextKeys);
  }, []);

  const checkAndSaveGradeSnapshot = useCallback(
    async (targetBundle, nextEarlyGrades = [], options = {}) => {
      const inDemo = options.demo ?? isDemoModeRef.current;
      if (inDemo) return;
      const mssv = targetBundle?.profile?.mssv;
      if (!mssv || !dataSource?.getGradeSnapshot) return;

      const runSession = options.sessionEpoch ?? sessionEpochRef.current;
      const runAck = options.ackEpoch ?? ackEpochRef.current;
      const isStaleSession = () =>
        sessionEpochRef.current !== runSession || (!inDemo && isDemoModeRef.current);

      try {
        const nextSnap = buildGradeSnapshot(targetBundle.transcriptCourses, nextEarlyGrades);
        const prevSnap = await dataSource.getGradeSnapshot(mssv);
        if (isStaleSession()) return;

        const diff = diffGradeSnapshots(prevSnap, nextSnap);
        const snapToSave =
          Array.isArray(nextEarlyGrades) && nextEarlyGrades.length === 0
            ? mergeSnapshotPreservingEarly(prevSnap, nextSnap)
            : nextSnap;
        await dataSource.saveGradeSnapshot?.(mssv, snapToSave);
        if (isStaleSession()) return;

        if (diff.totalNewCount > 0 && ackEpochRef.current === runAck) {
          const merged = [...new Set([...updatedCourseKeysRef.current, ...diff.allNewKeys])];
          applyUpdatedKeys(merged);
          Promise.resolve(dataSource.setBadgeCount?.(merged.length)).catch(() => {});
        }
      } catch {
        // Snapshot errors must never break data loading
      }
    },
    [dataSource, applyUpdatedKeys]
  );

  const handleAcknowledgeUpdates = useCallback(() => {
    ackEpochRef.current += 1;
    applyUpdatedKeys([]);
    Promise.resolve(dataSource?.clearBadge?.()).catch(() => {});
  }, [applyUpdatedKeys, dataSource]);

  const handleProjectedTrendChange = useCallback((nextPoints) => {
    const safeNext = Array.isArray(nextPoints) ? nextPoints : [];
    const nextKey = JSON.stringify(safeNext);
    setProjectedSemesters((prev) => (JSON.stringify(prev) === nextKey ? prev : safeNext));
  }, []);

  const [storedScheme, setStoredScheme] = useState(() => readStoredScheme());
  const [systemScheme, setSystemScheme] = useState(() => getSystemScheme());
  const effectiveScheme = storedScheme ?? systemScheme;

  useEffect(() => {
    applySchemeMeta(storedScheme);
  }, [storedScheme]);

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const onStorage = (e) => {
      if (e.key === "color-scheme") {
        setStoredScheme(e.newValue === "light" || e.newValue === "dark" ? e.newValue : null);
      }
    };
    window.addEventListener("storage", onStorage);

    let mq;
    const onMediaChange = (e) => setSystemScheme(e.matches ? "dark" : "light");
    if (typeof window.matchMedia === "function") {
      mq = window.matchMedia("(prefers-color-scheme: dark)");
      mq.addEventListener?.("change", onMediaChange);
    }

    return () => {
      window.removeEventListener("storage", onStorage);
      mq?.removeEventListener?.("change", onMediaChange);
    };
  }, []);

  const toggleScheme = () => {
    const target = effectiveScheme === "dark" ? "light" : "dark";
    const sys = getSystemScheme();
    const nextStored = target === sys ? null : target;
    setStoredScheme(nextStored);
    try {
      if (nextStored) localStorage.setItem("color-scheme", nextStored);
      else localStorage.removeItem("color-scheme");
    } catch {}
  };

  useEffect(() => {
    let active = true;
    const runSession = sessionEpochRef.current;
    const runAck = ackEpochRef.current;
    (async () => {
      try {
        const data = await dataSource.loadInitialData();
        if (!active || sessionEpochRef.current !== runSession || isDemoModeRef.current) return;
        if (data) {
          setBundle(data);
          await checkAndSaveGradeSnapshot(data, [], {
            sessionEpoch: runSession,
            ackEpoch: runAck,
          });
        }
      } catch (err) {
        if (active && sessionEpochRef.current === runSession && !isDemoModeRef.current) {
          setError(err?.message || "Không thể tải dữ liệu từ MyBK.");
        }
      } finally {
        if (active) setInitializing(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [dataSource, checkAndSaveGradeSnapshot]);

  const handleAuthAction = async (actionFn) => {
    const runSession = ++sessionEpochRef.current;
    const runAck = ++ackEpochRef.current;
    setLoading(true);
    setError("");
    try {
      const data = await actionFn();
      if (sessionEpochRef.current !== runSession) return;
      if (data) {
        isDemoModeRef.current = false;
        setIsDemoMode(false);
        applyUpdatedKeys([]);
        setBundle(data);
        await checkAndSaveGradeSnapshot(data, [], {
          demo: false,
          sessionEpoch: runSession,
          ackEpoch: runAck,
        });
      } else {
        setError("Chưa tìm thấy phiên MyBK đang đăng nhập. Hãy mở MyBK trước rồi thử lại.");
      }
    } catch (err) {
      if (sessionEpochRef.current === runSession) {
        setError(err?.message || "Không thể đăng nhập MyBK.");
      }
    } finally {
      if (sessionEpochRef.current === runSession) {
        setLoading(false);
      }
    }
  };

  const handleStartDemo = () => {
    sessionEpochRef.current += 1;
    ackEpochRef.current += 1;
    isDemoModeRef.current = true;
    setIsDemoMode(true);
    setLoading(false);
    setError("");
    earlyGradesBySemRef.current = {};
    setEarlyGradesBySem({});
    setLoadedEarlySemester(null);
    setEarlyError("");
    setMergeEarlyEnabled(false);
    setProjectedSemesters([]);
    applyUpdatedKeys([]);
    setActiveTab("overview");
    setBundle(createDemoBundle());
  };

  const handleRefresh = async () => {
    if (isDemoModeRef.current) {
      setError("");
      setBundle(createDemoBundle());
      return;
    }
    const runSession = sessionEpochRef.current;
    const runAck = ackEpochRef.current;
    setLoading(true);
    setError("");
    try {
      const data = await dataSource.refresh();
      if (sessionEpochRef.current !== runSession || isDemoModeRef.current) return;
      if (data) {
        setBundle(data);
        await checkAndSaveGradeSnapshot(data, earlyGrades, {
          sessionEpoch: runSession,
          ackEpoch: runAck,
        });
      }
    } catch (err) {
      if (sessionEpochRef.current === runSession && !isDemoModeRef.current) {
        setError(err?.message || "Không thể làm mới dữ liệu.");
      }
    } finally {
      if (sessionEpochRef.current === runSession) {
        setLoading(false);
      }
    }
  };

  const handleLogout = async () => {
    const wasDemo = isDemoModeRef.current;
    sessionEpochRef.current += 1;
    ackEpochRef.current += 1;
    isDemoModeRef.current = false;
    setIsDemoMode(false);
    setLoading(false);
    setBundle(null);
    setError("");
    earlyGradesBySemRef.current = {};
    setEarlyGradesBySem({});
    setLoadedEarlySemester(null);
    setEarlyError("");
    setMergeEarlyEnabled(false);
    setProjectedSemesters([]);
    applyUpdatedKeys([]);
    setActiveTab("overview");
    if (!wasDemo) {
      await Promise.resolve(dataSource.logout?.()).catch(() => {});
      await Promise.resolve(dataSource.clearBadge?.()).catch(() => {});
    }
  };

  const handleFetchEarly = async (semester) => {
    if (isDemoModeRef.current) {
      setEarlyError("");
      const nextMap = {
        ...earlyGradesBySemRef.current,
        [semester]: createDemoEarlyGrades(semester),
      };
      earlyGradesBySemRef.current = nextMap;
      setEarlyGradesBySem(nextMap);
      setLoadedEarlySemester(semester);
      return true;
    }
    const runSession = sessionEpochRef.current;
    const runAck = ackEpochRef.current;
    const targetBundle = bundle;
    setEarlyLoading(true);
    setEarlyError("");
    try {
      const list = await dataSource.fetchEarlyGrades(semester);
      if (sessionEpochRef.current !== runSession || isDemoModeRef.current) return false;
      const nextEarly = Array.isArray(list) ? list : [];
      const nextMap = { ...earlyGradesBySemRef.current, [semester]: nextEarly };
      earlyGradesBySemRef.current = nextMap;
      setEarlyGradesBySem(nextMap);
      setLoadedEarlySemester(semester);
      if (targetBundle) {
        const mergedEarly = flattenEarlyGradesBySem(nextMap);
        await checkAndSaveGradeSnapshot(targetBundle, mergedEarly, {
          sessionEpoch: runSession,
          ackEpoch: runAck,
        });
      }
      return true;
    } catch (err) {
      if (sessionEpochRef.current === runSession && !isDemoModeRef.current) {
        setEarlyError(err?.message || "Không thể tải điểm sớm.");
      }
      return false;
    } finally {
      if (sessionEpochRef.current === runSession) {
        setEarlyLoading(false);
      }
    }
  };

  const handleFetchSemesterDetails = useCallback(
    async (sem3) => {
      if (isDemoModeRef.current) {
        return createDemoEarlyGrades(sem3);
      }
      const list = await dataSource?.fetchEarlyGrades?.(sem3);
      return Array.isArray(list) ? list : [];
    },
    [dataSource]
  );

  const effectiveSummary = useMemo(() => {
    if (!bundle) return null;
    if (!mergeEarlyEnabled || earlyGrades.length === 0) return bundle.gpaSummary;
    return calculateExactGpa(bundle.transcriptCourses, bundle.ctdtSummary, {
      earlyGrades,
      ctdtBlocks: bundle.ctdtBlocks,
    });
  }, [bundle, mergeEarlyEnabled, earlyGrades]);

  const effectiveCtdtBlocks = useMemo(() => {
    if (!bundle) return [];
    return syncCtdtBlocksWithGrades(bundle.ctdtBlocks, bundle.transcriptCourses, {
      earlyGrades: mergeEarlyEnabled ? earlyGrades : [],
      summary: effectiveSummary,
    });
  }, [bundle, mergeEarlyEnabled, earlyGrades, effectiveSummary]);

  const effectiveTrendSemesters = useMemo(() => {
    if (!bundle) return [];
    return buildSemesterTrend(bundle.transcriptCourses, bundle.scholarshipSemesters, {
      earlyGrades,
      mergeEarlyEnabled,
      ctdtBlocks: bundle.ctdtBlocks,
    });
  }, [bundle, earlyGrades, mergeEarlyEnabled]);

  const effectivePredictions = useMemo(() => {
    if (!effectiveSummary) return [];
    return predictHonors(effectiveSummary);
  }, [effectiveSummary]);

  const supportsMatchMedia =
    typeof window !== "undefined" && typeof window.matchMedia === "function";

  if (initializing) {
    return (
      <MotionConfig reducedMotion={supportsMatchMedia ? "user" : "always"}>
        <main className="login-shell">
          <p className="muted">Đang tải dữ liệu...</p>
        </main>
      </MotionConfig>
    );
  }

  if (!bundle) {
    return (
      <MotionConfig reducedMotion={supportsMatchMedia ? "user" : "always"}>
        <LoginView
          dataSource={dataSource}
          onAuthenticated={handleAuthAction}
          onStartDemo={handleStartDemo}
          loading={loading}
          error={error}
          effectiveScheme={effectiveScheme}
          onToggleScheme={toggleScheme}
        />
      </MotionConfig>
    );
  }

  return (
    <MotionConfig reducedMotion={supportsMatchMedia ? "user" : "always"}>
      <div className={`bk-shell bk-variant-${variant}`}>
      <header className="bk-topbar">
        <div className="bk-topbar-inner">
          <div className="bk-masthead-row">
            <div className="bk-brand">
              <h1 className="truncate">{bundle.profile?.fullName || "BK Score"}</h1>
              <div className="bk-meta truncate">
                {bundle.profile?.mssv} · {bundle.profile?.classCode || "—"}
                {bundle.profile?.programName ? ` · ${bundle.profile.programName}` : ""}
              </div>
            </div>

            <div className="bk-header-actions">
              {variant === "sidepanel" && dataSource.openFullDashboard && (
                <button
                  type="button"
                  className="icon-btn"
                  title="Mở toàn màn hình"
                  aria-label="Mở toàn màn hình"
                  onClick={() => dataSource.openFullDashboard()}
                >
                  <IconExpand size={16} />
                </button>
              )}
              <button
                type="button"
                className="icon-btn"
                title={effectiveScheme === "dark" ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối"}
                aria-label={effectiveScheme === "dark" ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối"}
                onClick={toggleScheme}
              >
                {effectiveScheme === "dark" ? <IconSun size={16} /> : <IconMoon size={16} />}
              </button>
              <button
                type="button"
                className="icon-btn"
                title="Làm mới dữ liệu"
                aria-label="Làm mới dữ liệu"
                disabled={loading}
                onClick={handleRefresh}
              >
                <IconRefresh size={16} />
              </button>
              <button
                type="button"
                className="icon-btn icon-btn-danger"
                title="Đăng xuất"
                aria-label="Đăng xuất"
                onClick={handleLogout}
              >
                <IconLogout size={16} />
              </button>
            </div>
          </div>

          <div className="bk-nav-slot">
            <TabsNav tabs={TABS} activeId={activeTab} onChange={setActiveTab} />
          </div>
        </div>
      </header>

      <main className="bk-main">
        {isDemoMode && (
          <div className="notice notice-info row-between" role="status">
            <span>Đang xem chế độ dữ liệu mẫu · Không kết nối MyBK</span>
            <button type="button" className="btn btn-sm" onClick={handleLogout}>
              Thoát chế độ mẫu
            </button>
          </div>
        )}

        {updatedCourseKeys.length > 0 && (
          <div className="notice notice-info row-between" role="status">
            <span>Có {updatedCourseKeys.length} môn vừa cập nhật điểm mới</span>
            <button
              type="button"
              className="btn btn-sm"
              onClick={handleAcknowledgeUpdates}
            >
              Đã xem
            </button>
          </div>
        )}

        {error && (
          <div className="notice notice-danger" role="alert">
            {error}
          </div>
        )}

        <AnimatedPanel active={activeTab === "overview"} id="panel-overview" labelledBy="tab-overview">
          <OverviewTab
            profile={bundle.profile}
            summary={effectiveSummary}
            predictions={effectivePredictions}
            mergeEarlyEnabled={mergeEarlyEnabled}
            scholarshipSemesters={effectiveTrendSemesters}
            projectedSemesters={projectedSemesters}
            ctdtBlocks={effectiveCtdtBlocks}
            transcriptCourses={bundle.transcriptCourses}
            socialWork={bundle.socialWork ?? null}
          />
        </AnimatedPanel>

        <AnimatedPanel active={activeTab === "simulator"} id="panel-simulator" labelledBy="tab-simulator">
          <SimulatorTab
            key={bundle.profile?.mssv || "student"}
            studentId={bundle.profile?.mssv || "anon"}
            profile={bundle.profile}
            baseSummary={effectiveSummary}
            ctdtBlocks={effectiveCtdtBlocks}
            currentSemesterCode={bundle.currentSemesterCode}
            transcriptCourses={bundle.transcriptCourses}
            earlyGrades={earlyGrades}
            mergeEarlyEnabled={mergeEarlyEnabled}
            onProjectedTrendChange={handleProjectedTrendChange}
          />
        </AnimatedPanel>

        <AnimatedPanel active={activeTab === "transcript"} id="panel-transcript" labelledBy="tab-transcript">
          <TranscriptTab
            key={bundle.profile?.mssv || "student"}
            profile={bundle.profile}
            summary={effectiveSummary}
            transcriptCourses={bundle.transcriptCourses}
            dedupedCourses={effectiveSummary?.dedupedCourses}
            scholarshipSemesters={effectiveTrendSemesters}
            ctdtBlocks={effectiveCtdtBlocks}
            outsideCtdt={bundle.outsideCtdt}
            defaultSemester={bundle.currentSemesterCode}
            earlyGrades={earlyGrades}
            loadedEarlySemester={loadedEarlySemester}
            earlyLoading={earlyLoading}
            earlyError={earlyError}
            mergeEarlyEnabled={mergeEarlyEnabled}
            onToggleMergeEarly={setMergeEarlyEnabled}
            onFetchEarly={handleFetchEarly}
            onFetchSemesterDetails={handleFetchSemesterDetails}
            updatedCourseKeys={updatedCourseKeys}
          />
        </AnimatedPanel>
      </main>
    </div>
    </MotionConfig>
  );
}
