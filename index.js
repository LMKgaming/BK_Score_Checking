import chalk from "chalk";
import prompts from "prompts";
import {
  loginWithCas,
  fetchEarlyGrades,
  fetchStudentBundle,
  calculateExactGpa,
  predictHonors,
  score10ToGpa4,
} from "@bksc/core";

function colorGrade(gradeVal) {
  const score = parseFloat(gradeVal);
  if (Number.isNaN(score)) return chalk.white(gradeVal);
  if (score >= 8.5) return chalk.green.bold(gradeVal);
  if (score >= 7.0) return chalk.cyan.bold(gradeVal);
  if (score >= 5.0) return chalk.yellow.bold(gradeVal);
  return chalk.red.bold(gradeVal);
}

function colorGpa(point) {
  if (point === 4.0) return chalk.green.bold(point);
  if (point >= 3.0) return chalk.cyan.bold(point);
  if (point > 0) return chalk.yellow.bold(point);
  return chalk.red.bold(point);
}

function getClassification(pt) {
  if (pt >= 3.595) return chalk.green.bold("Xuất sắc (Excellent)");
  if (pt >= 3.195) return chalk.green.bold("Giỏi (Very Good)");
  if (pt >= 2.495) return chalk.cyan.bold("Khá (Good)");
  if (pt >= 1.995) return chalk.yellow.bold("Trung bình (Average)");
  if (pt >= 1.0) return chalk.yellow.bold("Yếu (Below Average)");
  return chalk.red.bold("Kém (Poor)");
}

function printSemesterTranscript(subjects) {
  if (!subjects || subjects.length === 0) {
    console.log(chalk.yellow("Không có dữ liệu điểm sớm cho học kỳ này."));
    return;
  }

  let totalPointTimesCredit = 0;
  let totalCredit = 0;

  subjects.forEach((item, index) => {
    const schar = item.soTinChi > 1 ? "s" : "";
    if (item.totalGrade !== null && item.soTinChi > 0) {
      totalCredit += item.soTinChi;
    }

    console.log(
      chalk.bold.cyanBright(`${index + 1}. [${item.maMonHoc}] ${item.tenMonHocEn || item.tenMonHoc}`)
    );
    console.log(
      chalk.gray(`   ${item.tenMonHoc} `) + chalk.yellow(`(${item.soTinChi} credit${schar})`)
    );

    if (item.components.length > 0) {
      item.components.forEach((comp) => {
        let label = comp.nameEn || comp.code;
        if (comp.nameVi) label += ` (${comp.nameVi})`;
        console.log(
          chalk.white("   - ") +
            label.padEnd(35) +
            chalk.dim(` ${comp.percentage}%: `) +
            colorGrade(comp.grade)
        );
      });
    } else {
      console.log(chalk.gray("   - (No detailed components)"));
    }

    const totalDisplay = item.totalGrade !== null ? String(item.totalGrade) : "N/A";
    const scale4pt = item.totalGrade !== null ? score10ToGpa4(item.totalGrade) : 0;
    if (item.totalGrade !== null) {
      totalPointTimesCredit += scale4pt * item.soTinChi;
    }

    console.log(
      chalk.bold("   -> ") +
        chalk.bold("Total: ") +
        colorGrade(totalDisplay) +
        chalk.bold(" (GPA score: ") +
        colorGpa(scale4pt) +
        chalk.bold(")\n")
    );
  });

  const gpa = totalCredit > 0 ? Math.round((totalPointTimesCredit / totalCredit) * 100) / 100 : 0;
  console.log(`GPA học kỳ (hệ 4, 2 chữ số): ${chalk.bold(gpa.toFixed(2))}`);
  console.log(`Xếp loại học kỳ: ${getClassification(gpa)}\n`);
}

function printCumulativeSummary(summary, predictions) {
  console.log(chalk.bold.magenta("=== TỔNG KẾT TÍCH LŨY & DỰ ĐOÁN TỐT NGHIỆP (2 CHỮ SỐ) ==="));
  console.log(
    `Tín chỉ: ${chalk.bold(`${summary.earnedCredits}/${summary.requiredCredits}`)} ` +
      chalk.gray(`(${summary.gradedCredits} TC tính GPA + ${summary.exemptCredits} TC miễn | còn lại ${summary.remainingCredits} TC)`)
  );
  console.log(
    `ĐTB hệ 10: ${chalk.bold(summary.gpa10Exact.toFixed(4))} ` +
      chalk.gray(`(làm tròn 2 số: ${summary.gpa10Round2.toFixed(2)})`)
  );
  console.log(
    `GPA hệ 4: ${chalk.bold(summary.gpa4Exact.toFixed(4))} ` +
      chalk.cyan(`(xét tốt nghiệp: ${summary.gpa4Round2.toFixed(2)} | MyBK 1 số: ${summary.gpa4Round1.toFixed(1)})`)
  );
  if (summary.mergedEarlyCount > 0) {
    console.log(chalk.green(`Đã ghép thêm ${summary.mergedEarlyCount} môn điểm sớm chưa đồng bộ.`));
  }
  if ((summary.improvementCredits || 0) > 0) {
    console.log(
      chalk.cyan(
        `Tín chỉ học cải thiện (môn đã đạt): ${summary.improvementCredits} TC (không tính vào ngưỡng 5% học lại).`
      )
    );
  }
  if (summary.exceedsRetakeLimit) {
    console.log(
      chalk.red.bold(
        `Cảnh báo: Tín chỉ học lại môn không đạt (${summary.retakeCredits} TC = ${(summary.retakeRatio * 100).toFixed(2)}%) vượt ngưỡng 5%!`
      )
    );
  }
  console.log("");
  for (const tier of predictions) {
    const label = `${tier.name} (≥ ${tier.displayThreshold.toFixed(2)} / gốc ${tier.rawThreshold})`.padEnd(32);
    if (tier.status === "guaranteed") {
      console.log(`• ${label} ${chalk.green.bold("Chắc chắn đạt")}`);
    } else if (tier.status === "achievable") {
      console.log(
        `• ${label} Cần TB ≥ ${chalk.cyan.bold(tier.requiredAvgGpa4.toFixed(2))}/TC cho ${summary.remainingCredits} TC còn lại`
      );
    } else {
      console.log(
        `• ${label} ${chalk.red.bold("Không đủ nếu không học cải thiện")} ${chalk.gray(`(tối đa ${tier.maxAchievableGpa4.toFixed(4)})`)}`
      );
    }
  }
}

const main = async (username, password, semester) => {
  console.log(chalk.grey.bold("Đang đăng nhập CAS (HTTP thuần)..."));
  const { token, mssv } = await loginWithCas(username, password);
  console.log(chalk.green.bold(`Đã tìm thấy MSSV: ${mssv}`));

  const semStr = String(semester || "").trim();
  const [earlyGrades, bundle] = await Promise.all([
    /^\d{3}$/.test(semStr) ? fetchEarlyGrades(token, semStr) : Promise.resolve([]),
    fetchStudentBundle(token, { earlySemester: semStr }),
  ]);

  if (/^\d{3}$/.test(semStr)) {
    console.log(chalk.bold.magenta(`\n=== ĐIỂM SỚM HỌC KỲ ${semStr} ===`));
    printSemesterTranscript(earlyGrades);
  }

  const mergedSummary = calculateExactGpa(bundle.transcriptCourses, bundle.ctdtSummary, {
    earlyGrades,
    ctdtBlocks: bundle.ctdtBlocks,
  });
  const predictions = predictHonors(mergedSummary);
  printCumulativeSummary(mergedSummary, predictions);
};

const start = async () => {
  const response = await prompts([
    {
      type: "text",
      name: "username",
      message: "Enter BKNetID (or @hcmut.edu.vn email): ",
    },
    {
      type: "password",
      name: "password",
      message: "Enter password: ",
    },
    {
      type: "text",
      name: "semester",
      message: "Enter semester (231, 252, 261, etc.): ",
    },
  ]);

  if (!response.username || !response.password) {
    console.log(chalk.yellow("Đã hủy đăng nhập."));
    process.exit(0);
  }

  try {
    await main(response.username, response.password, response.semester);
  } catch (error) {
    console.log(chalk.red.bold(error?.message || "Lỗi đăng nhập, vui lòng thử lại!"));
    process.exit(1);
  }
};

start();
