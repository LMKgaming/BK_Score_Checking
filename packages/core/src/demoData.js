import { LETTER_TO_GPA4 } from "./constants.js";
import { calculateExactGpa, calculateSemesterSummary, parseSemesterNumeric } from "./gpa.js";
import { predictHonors } from "./predictor.js";

const DEMO_PROFILE = {
  mssv: "2310999",
  fullName: "NGUYỄN MINH KHÔI (MẪU)",
  classCode: "MT23KHM1",
  faculty: "Khoa KH&KT Máy tính",
  programCode: "DH_KHMT",
  programName: "Khoa học Máy tính",
  applyYear: "2023",
  currentSemesterTitle: "Năm học 2026 - 2027 / Học kỳ 1",
  lastUpdated: "15/12/2026 09:00",
};

const REQUIRED_CREDITS = 128;

const DEMO_TRANSCRIPT_COURSES = [
  // Miễn / Bảo lưu (BL)
  { maHocKy: "BL", maMonHoc: "LA1003", tenMonHoc: "Anh văn 1", soTinChi: 2, diemSo: 12, diemChu: "MT", diemDat: "1" },
  { maHocKy: "BL", maMonHoc: "LA1005", tenMonHoc: "Anh văn 2", soTinChi: 2, diemSo: 12, diemChu: "MT", diemDat: "1" },

  // HK1 2023-2024 (20231)
  { maHocKy: "20231", maMonHoc: "MT1003", tenMonHoc: "Giải tích 1", soTinChi: 4, diemSo: 8.6, diemChu: "A", diemDat: "1" },
  { maHocKy: "20231", maMonHoc: "MT1007", tenMonHoc: "Đại số tuyến tính", soTinChi: 3, diemSo: 3.2, diemChu: "F", diemDat: "0" },
  { maHocKy: "20231", maMonHoc: "PH1003", tenMonHoc: "Vật lý 1", soTinChi: 4, diemSo: 7.4, diemChu: "B", diemDat: "1" },
  { maHocKy: "20231", maMonHoc: "PH1007", tenMonHoc: "Thí nghiệm Vật lý", soTinChi: 1, diemSo: 9.6, diemChu: "A+", diemDat: "1" },
  { maHocKy: "20231", maMonHoc: "SP1031", tenMonHoc: "Triết học Mác - Lênin", soTinChi: 3, diemSo: 6.8, diemChu: "C+", diemDat: "1" },
  { maHocKy: "20231", maMonHoc: "CO1007", tenMonHoc: "Cấu trúc rời rạc cho KHMT", soTinChi: 4, diemSo: 8.7, diemChu: "A", diemDat: "1" },
  { maHocKy: "20231", maMonHoc: "PE1003", tenMonHoc: "Giáo dục thể chất 1", soTinChi: 0, diemSo: null, diemChu: "DT", diemDat: "1" },

  // HK2 2023-2024 (20232) - học lại MT1007 (F -> B)
  { maHocKy: "20232", maMonHoc: "MT1007", tenMonHoc: "Đại số tuyến tính", soTinChi: 3, diemSo: 7.6, diemChu: "B", diemDat: "1" },
  { maHocKy: "20232", maMonHoc: "MT1005", tenMonHoc: "Giải tích 2", soTinChi: 4, diemSo: 8.2, diemChu: "B+", diemDat: "1" },
  { maHocKy: "20232", maMonHoc: "CH1003", tenMonHoc: "Hóa đại cương", soTinChi: 3, diemSo: 6.2, diemChu: "C", diemDat: "1" },
  { maHocKy: "20232", maMonHoc: "SP1033", tenMonHoc: "Kinh tế chính trị Mác - Lênin", soTinChi: 2, diemSo: 7.8, diemChu: "B", diemDat: "1" },
  { maHocKy: "20232", maMonHoc: "CO1023", tenMonHoc: "Hệ thống số", soTinChi: 3, diemSo: 8.1, diemChu: "B+", diemDat: "1" },
  { maHocKy: "20232", maMonHoc: "CO1027", tenMonHoc: "Kỹ thuật lập trình", soTinChi: 3, diemSo: 9.5, diemChu: "A+", diemDat: "1" },
  { maHocKy: "20232", maMonHoc: "MI1003", tenMonHoc: "Giáo dục quốc phòng", soTinChi: 0, diemSo: null, diemChu: "DT", diemDat: "1" },

  // HK1 2024-2025 (20241) - kèm môn ngoài khung IM1021
  { maHocKy: "20241", maMonHoc: "MT2013", tenMonHoc: "Xác suất và Thống kê", soTinChi: 4, diemSo: 8.9, diemChu: "A", diemDat: "1" },
  { maHocKy: "20241", maMonHoc: "SP1035", tenMonHoc: "Chủ nghĩa xã hội khoa học", soTinChi: 2, diemSo: 7.3, diemChu: "B", diemDat: "1" },
  { maHocKy: "20241", maMonHoc: "CO2003", tenMonHoc: "Cấu trúc dữ liệu và giải thuật", soTinChi: 4, diemSo: 7.4, diemChu: "B", diemDat: "1" },
  { maHocKy: "20241", maMonHoc: "CO2007", tenMonHoc: "Kiến trúc máy tính", soTinChi: 4, diemSo: 7.8, diemChu: "B", diemDat: "1" },
  { maHocKy: "20241", maMonHoc: "CO2011", tenMonHoc: "Mô hình hóa toán học", soTinChi: 3, diemSo: 8.3, diemChu: "B+", diemDat: "1" },
  { maHocKy: "20241", maMonHoc: "IM1021", tenMonHoc: "Khởi nghiệp", soTinChi: 3, diemSo: 9.1, diemChu: "A", diemDat: "1" },

  // HK2 2024-2025 (20242) - cải thiện CO2003 (B -> A)
  { maHocKy: "20242", maMonHoc: "SP1037", tenMonHoc: "Tư tưởng Hồ Chí Minh", soTinChi: 2, diemSo: 8.1, diemChu: "B+", diemDat: "1" },
  { maHocKy: "20242", maMonHoc: "CO2003", tenMonHoc: "Cấu trúc dữ liệu và giải thuật", soTinChi: 4, diemSo: 9.0, diemChu: "A", diemDat: "1" },
  { maHocKy: "20242", maMonHoc: "CO2013", tenMonHoc: "Hệ cơ sở dữ liệu", soTinChi: 4, diemSo: 8.6, diemChu: "A", diemDat: "1" },
  { maHocKy: "20242", maMonHoc: "CO2017", tenMonHoc: "Hệ điều hành", soTinChi: 3, diemSo: 8.2, diemChu: "B+", diemDat: "1" },
  { maHocKy: "20242", maMonHoc: "CO2039", tenMonHoc: "Lập trình nâng cao", soTinChi: 4, diemSo: 9.2, diemChu: "A", diemDat: "1" },
  { maHocKy: "20242", maMonHoc: "CO3011", tenMonHoc: "Quản lý dự án phần mềm", soTinChi: 3, diemSo: 8.5, diemChu: "A", diemDat: "1" },

  // HK1 2025-2026 (20251)
  { maHocKy: "20251", maMonHoc: "SP1039", tenMonHoc: "Lịch sử Đảng Cộng sản Việt Nam", soTinChi: 2, diemSo: 7.7, diemChu: "B", diemDat: "1" },
  { maHocKy: "20251", maMonHoc: "CO3001", tenMonHoc: "Công nghệ phần mềm", soTinChi: 3, diemSo: 8.8, diemChu: "A", diemDat: "1" },
  { maHocKy: "20251", maMonHoc: "CO3007", tenMonHoc: "Đánh giá hiệu năng hệ thống", soTinChi: 3, diemSo: 8.0, diemChu: "B+", diemDat: "1" },
  { maHocKy: "20251", maMonHoc: "CO3017", tenMonHoc: "Kiến trúc phần mềm", soTinChi: 3, diemSo: 8.3, diemChu: "B+", diemDat: "1" },
  { maHocKy: "20251", maMonHoc: "CO3029", tenMonHoc: "Khai phá dữ liệu", soTinChi: 3, diemSo: 8.6, diemChu: "A", diemDat: "1" },
  { maHocKy: "20251", maMonHoc: "CO3061", tenMonHoc: "Nhập môn trí tuệ nhân tạo", soTinChi: 3, diemSo: 9.6, diemChu: "A+", diemDat: "1" },
  { maHocKy: "20251", maMonHoc: "CO3093", tenMonHoc: "Mạng máy tính", soTinChi: 3, diemSo: 7.5, diemChu: "B", diemDat: "1" },
];

const DEMO_BLOCK_DEFINITIONS = [
  {
    id: "1",
    name: "Đại cương",
    groupType: "Bắt buộc",
    isRequired: true,
    requiredCredits: 38,
    codes: [
      { maMonHoc: "LA1003", tenMonHoc: "Anh văn 1", soTinChi: 2 },
      { maMonHoc: "LA1005", tenMonHoc: "Anh văn 2", soTinChi: 2 },
      { maMonHoc: "MT1003", tenMonHoc: "Giải tích 1", soTinChi: 4 },
      { maMonHoc: "MT1007", tenMonHoc: "Đại số tuyến tính", soTinChi: 3 },
      { maMonHoc: "PH1003", tenMonHoc: "Vật lý 1", soTinChi: 4 },
      { maMonHoc: "PH1007", tenMonHoc: "Thí nghiệm Vật lý", soTinChi: 1 },
      { maMonHoc: "SP1031", tenMonHoc: "Triết học Mác - Lênin", soTinChi: 3 },
      { maMonHoc: "MT1005", tenMonHoc: "Giải tích 2", soTinChi: 4 },
      { maMonHoc: "CH1003", tenMonHoc: "Hóa đại cương", soTinChi: 3 },
      { maMonHoc: "SP1033", tenMonHoc: "Kinh tế chính trị Mác - Lênin", soTinChi: 2 },
      { maMonHoc: "MT2013", tenMonHoc: "Xác suất và Thống kê", soTinChi: 4 },
      { maMonHoc: "SP1035", tenMonHoc: "Chủ nghĩa xã hội khoa học", soTinChi: 2 },
      { maMonHoc: "SP1037", tenMonHoc: "Tư tưởng Hồ Chí Minh", soTinChi: 2 },
      { maMonHoc: "SP1039", tenMonHoc: "Lịch sử Đảng Cộng sản Việt Nam", soTinChi: 2 },
      { maMonHoc: "PE1003", tenMonHoc: "Giáo dục thể chất 1", soTinChi: 0 },
      { maMonHoc: "MI1003", tenMonHoc: "Giáo dục quốc phòng", soTinChi: 0 },
    ],
  },
  {
    id: "2",
    name: "Cơ sở ngành",
    groupType: "Bắt buộc",
    isRequired: true,
    requiredCredits: 32,
    codes: [
      { maMonHoc: "CO1007", tenMonHoc: "Cấu trúc rời rạc cho KHMT", soTinChi: 4 },
      { maMonHoc: "CO1023", tenMonHoc: "Hệ thống số", soTinChi: 3 },
      { maMonHoc: "CO1027", tenMonHoc: "Kỹ thuật lập trình", soTinChi: 3 },
      { maMonHoc: "CO2003", tenMonHoc: "Cấu trúc dữ liệu và giải thuật", soTinChi: 4 },
      { maMonHoc: "CO2007", tenMonHoc: "Kiến trúc máy tính", soTinChi: 4 },
      { maMonHoc: "CO2011", tenMonHoc: "Mô hình hóa toán học", soTinChi: 3 },
      { maMonHoc: "CO2013", tenMonHoc: "Hệ cơ sở dữ liệu", soTinChi: 4 },
      { maMonHoc: "CO2017", tenMonHoc: "Hệ điều hành", soTinChi: 3 },
      { maMonHoc: "CO2039", tenMonHoc: "Lập trình nâng cao", soTinChi: 4 },
    ],
  },
  {
    id: "3",
    name: "Chuyên ngành",
    groupType: "Bắt buộc",
    isRequired: true,
    requiredCredits: 42,
    codes: [
      { maMonHoc: "CO3001", tenMonHoc: "Công nghệ phần mềm", soTinChi: 3 },
      { maMonHoc: "CO3007", tenMonHoc: "Đánh giá hiệu năng hệ thống", soTinChi: 3 },
      { maMonHoc: "CO3011", tenMonHoc: "Quản lý dự án phần mềm", soTinChi: 3 },
      { maMonHoc: "CO3017", tenMonHoc: "Kiến trúc phần mềm", soTinChi: 3 },
      { maMonHoc: "CO3029", tenMonHoc: "Khai phá dữ liệu", soTinChi: 3 },
      { maMonHoc: "CO3061", tenMonHoc: "Nhập môn trí tuệ nhân tạo", soTinChi: 3 },
      { maMonHoc: "CO3093", tenMonHoc: "Mạng máy tính", soTinChi: 3 },
      { maMonHoc: "CO3005", tenMonHoc: "Nguyên lý ngôn ngữ lập trình", soTinChi: 4 },
      { maMonHoc: "CO3117", tenMonHoc: "Học máy", soTinChi: 3 },
      { maMonHoc: "CO3013", tenMonHoc: "Xây dựng chương trình dịch", soTinChi: 3 },
      { maMonHoc: "CO3021", tenMonHoc: "Hệ quản trị cơ sở dữ liệu", soTinChi: 3 },
      { maMonHoc: "CO3033", tenMonHoc: "Bảo mật hệ thống thông tin", soTinChi: 3 },
      { maMonHoc: "CO3065", tenMonHoc: "Công nghệ phần mềm nâng cao", soTinChi: 3 },
      { maMonHoc: "CO3091", tenMonHoc: "Thực tập chuyên môn", soTinChi: 2 },
    ],
  },
  {
    id: "4",
    name: "Tốt nghiệp",
    groupType: "Bắt buộc",
    isRequired: true,
    requiredCredits: 16,
    codes: [
      { maMonHoc: "CO3335", tenMonHoc: "Thực tập ngoài trường", soTinChi: 2 },
      { maMonHoc: "CO4029", tenMonHoc: "Đồ án chuyên ngành", soTinChi: 4 },
      { maMonHoc: "CO4337", tenMonHoc: "Đồ án tốt nghiệp", soTinChi: 6 },
      { maMonHoc: "CO4031", tenMonHoc: "Chuyên đề nghiên cứu KHMT", soTinChi: 4 },
    ],
  },
];

const DEMO_MAIN_SEMESTERS_ASC = ["20231", "20232", "20241", "20242", "20251"];

function buildLatestPassedMap(courses) {
  const map = new Map();
  for (const row of courses) {
    const code = String(row.maMonHoc || "").trim().toUpperCase();
    const prev = map.get(code);
    if (!prev) {
      map.set(code, row);
      continue;
    }
    const prevPassed = String(prev.diemDat) === "1";
    const rowPassed = String(row.diemDat) === "1";
    if (rowPassed && (!prevPassed || Number(row.diemSo) >= Number(prev.diemSo))) {
      map.set(code, row);
    } else if (!prevPassed && Number(row.diemSo) >= Number(prev.diemSo)) {
      map.set(code, row);
    }
  }
  return map;
}

function buildDemoBlocks(transcriptCourses) {
  const bestByCode = buildLatestPassedMap(transcriptCourses);
  return DEMO_BLOCK_DEFINITIONS.map((def) => {
    let earnedCredits = 0;
    const courses = def.codes.map((entry) => {
      const record = bestByCode.get(entry.maMonHoc);
      const passed = Boolean(record && String(record.diemDat) === "1");
      if (passed) earnedCredits += entry.soTinChi;
      return {
        maMonHoc: entry.maMonHoc,
        tenMonHoc: entry.tenMonHoc,
        soTinChi: entry.soTinChi,
        diemSo: record ? record.diemSo : null,
        diemChu: record ? record.diemChu : "--",
        passed,
        temporaryPass: false,
        ghichu: null,
      };
    });
    return {
      id: def.id,
      name: def.name,
      groupType: def.groupType,
      isRequired: def.isRequired,
      requiredCredits: def.requiredCredits,
      earnedCredits,
      completed: earnedCredits >= def.requiredCredits,
      courses,
    };
  });
}

function buildScholarshipSemesters(transcriptCourses, ctdtBlocks) {
  // Ordered newest-first to match MyBK API (GpaTrendChart reverses to chronological order)
  const desc = [];
  for (const sem of DEMO_MAIN_SEMESTERS_ASC) {
    const semSummary = calculateSemesterSummary(transcriptCourses, sem);
    const semNum = parseSemesterNumeric(sem);
    const upToRows = transcriptCourses.filter((row) => {
      const n = parseSemesterNumeric(row.maHocKy);
      return n === 0 || n <= semNum;
    });
    const cumSummary = calculateExactGpa(upToRows, { sotctl: `0/${REQUIRED_CREDITS}` }, { ctdtBlocks });
    desc.unshift({
      maNamHocHocKy: sem,
      diemTBTLHKHe4: cumSummary.gradedCredits > 0 ? semSummary.gpa4Round2.toFixed(2) : "0.00",
      diemTBTLChungHe4: cumSummary.gpa4Round2.toFixed(2),
      diemTBTLHKHe10: semSummary.gpa10Round2.toFixed(2),
    });
  }
  return desc;
}

export function createDemoBundle() {
  const transcriptCourses = DEMO_TRANSCRIPT_COURSES.map((row) => ({ ...row }));
  const ctdtBlocks = buildDemoBlocks(transcriptCourses);
  const gpaSummary = calculateExactGpa(
    transcriptCourses,
    { sotctl: `0/${REQUIRED_CREDITS}` },
    { ctdtBlocks }
  );
  const ctdtSummary = {
    masv: DEMO_PROFILE.mssv,
    sotctl: `${gpaSummary.earnedCredits}/${REQUIRED_CREDITS}`,
    tbtlhe10: `${gpaSummary.gpa10Round2.toFixed(2)}/10`,
    tbtlhe4: `${gpaSummary.gpa4Round1.toFixed(1)}/4.0`,
    mactdt: DEMO_PROFILE.programCode,
    namapdung: DEMO_PROFILE.applyYear,
    tenctdt: DEMO_PROFILE.programName,
    tenkhoa: DEMO_PROFILE.faculty,
  };
  const scholarshipSemesters = buildScholarshipSemesters(transcriptCourses, ctdtBlocks);
  const predictions = predictHonors(gpaSummary);

  return {
    profile: { ...DEMO_PROFILE },
    ctdtSummary,
    ctdtBlocks,
    outsideCtdt: [
      {
        maMonHoc: "IM1021",
        tenMonHoc: "Khởi nghiệp",
        soTinChi: 3,
        diemSo: 9.1,
        diemChu: "A",
        ghiChu: null,
      },
    ],
    transcriptCourses,
    transcriptSemesters: scholarshipSemesters.map((s) => ({ ...s })),
    scholarshipSemesters,
    currentSemesterCode: "261",
    gpaSummary,
    predictions,
    socialWork: { totalDays: 12.5, activityCount: 8 },
    isDemo: true,
    fetchedAt: new Date().toISOString(),
  };
}

function normalizeDemoSemester(semester) {
  const raw = String(semester ?? "261").trim().toUpperCase();
  if (!raw) return { sem3: "261", sem5: "20261" };
  if (/^20\d{3}$/.test(raw)) return { sem3: raw.slice(2), sem5: raw };
  if (/^\d{3}$/.test(raw)) return { sem3: raw, sem5: `20${raw}` };
  return null;
}

function clampScore(value) {
  return Math.max(0, Math.min(10, Math.round(value * 10) / 10));
}

function buildDeterministicDemoComponents(course) {
  const credits = Number(course.soTinChi) || 0;
  const score = clampScore(Number(course.diemSo));

  if (credits === 1) {
    return [
      {
        code: "tn",
        nameEn: "Lab",
        nameVi: "Thí nghiệm",
        percentage: 100,
        grade: score.toFixed(1),
        gradeValue: score,
      },
    ];
  }

  const codeStr = String(course.maMonHoc || "");
  let hash = 0;
  for (let i = 0; i < codeStr.length; i++) {
    hash += codeStr.charCodeAt(i);
  }
  const ktOffset = ((hash % 5) - 2) * 0.2;
  const btlOffset = (((hash >> 2) % 5) - 2) * 0.2 + 0.3;

  const kt = clampScore(score + ktOffset);
  const btl = clampScore(score + btlOffset);
  const thi = clampScore((score - 0.2 * kt - 0.3 * btl) / 0.5);

  return [
    {
      code: "kt",
      nameEn: "Midterm Exam",
      nameVi: "KT",
      percentage: 20,
      grade: kt.toFixed(1),
      gradeValue: kt,
    },
    {
      code: "btl",
      nameEn: "Assignment",
      nameVi: "BTL",
      percentage: 30,
      grade: btl.toFixed(1),
      gradeValue: btl,
    },
    {
      code: "thi",
      nameEn: "Final Exam",
      nameVi: "Thi",
      percentage: 50,
      grade: thi.toFixed(1),
      gradeValue: thi,
    },
  ];
}

export function createDemoEarlyGrades(semester = "261") {
  const normalized = normalizeDemoSemester(semester);
  if (!normalized) return [];

  if (normalized.sem3 === "261") {
    return [
      {
        maMonHoc: "CO3117",
        tenMonHoc: "Học máy",
        tenMonHocEn: "Machine Learning",
        soTinChi: 3,
        maHocKy: "20261",
        totalGrade: 8.6,
        diemChu: "A",
        gpa4: 4.0,
        components: [
          { code: "kt", nameEn: "Midterm Exam", nameVi: "KT", percentage: 25, grade: "8.0", gradeValue: 8.0 },
          { code: "btl", nameEn: "Assignment", nameVi: "BTL", percentage: 25, grade: "9.0", gradeValue: 9.0 },
          { code: "thi", nameEn: "Final Exam", nameVi: "Thi", percentage: 50, grade: "8.7", gradeValue: 8.7 },
        ],
      },
      {
        maMonHoc: "CO3005",
        tenMonHoc: "Nguyên lý ngôn ngữ lập trình",
        tenMonHocEn: "Principles of Programming Languages",
        soTinChi: 4,
        maHocKy: "20261",
        totalGrade: null,
        diemChu: null,
        gpa4: null,
        components: [
          { code: "kt", nameEn: "Midterm Exam", nameVi: "KT", percentage: 20, grade: "7.5", gradeValue: 7.5 },
          { code: "btl", nameEn: "Assignment", nameVi: "BTL", percentage: 30, grade: "8.5", gradeValue: 8.5 },
          { code: "thi", nameEn: "Final Exam", nameVi: "Thi", percentage: 50, grade: "N/A", gradeValue: null },
        ],
      },
    ];
  }

  const matches = DEMO_TRANSCRIPT_COURSES.filter(
    (c) => c.maHocKy === normalized.sem5
  );
  if (matches.length === 0) return [];

  const results = [];
  for (const c of matches) {
    const letter = String(c.diemChu || "").trim().toUpperCase();
    const credits = Number(c.soTinChi) || 0;
    const score = Number(c.diemSo);
    if (
      letter === "MT" ||
      letter === "DT" ||
      credits <= 0 ||
      c.diemSo === null ||
      !Number.isFinite(score) ||
      score < 0 ||
      score > 10
    ) {
      continue;
    }

    const totalGrade = clampScore(score);
    results.push({
      maMonHoc: c.maMonHoc,
      tenMonHoc: c.tenMonHoc,
      tenMonHocEn: "",
      soTinChi: credits,
      maHocKy: c.maHocKy,
      totalGrade,
      diemChu: letter,
      gpa4: LETTER_TO_GPA4[letter] ?? null,
      components: buildDeterministicDemoComponents(c),
    });
  }
  return results;
}
