const input = document.querySelector("#dataInput");
const analyzeBtn = document.querySelector("#analyzeBtn");
const apiKeyBtn = document.querySelector("#apiKeyBtn");
const apiKeyPanel = document.querySelector("#apiKeyPanel");
const apiKeyInput = document.querySelector("#apiKeyInput");
const saveApiKeyBtn = document.querySelector("#saveApiKeyBtn");
const removeApiKeyBtn = document.querySelector("#removeApiKeyBtn");
const sampleBtn = document.querySelector("#sampleBtn");
const clearBtn = document.querySelector("#clearBtn");
const parseStatus = document.querySelector("#parseStatus");
const metrics = document.querySelector("#metrics");
const metricSelect = document.querySelector("#metricSelect");
const table = document.querySelector("#previewTable");
const reportOutput = document.querySelector("#reportOutput");
const chartCanvas = document.querySelector("#chartCanvas");
const copyBtn = document.querySelector("#copyBtn");
const geminiBtn = document.querySelector("#geminiBtn");
const wordBtn = document.querySelector("#wordBtn");
const xlsxBtn = document.querySelector("#xlsxBtn");
const pdfBtn = document.querySelector("#pdfBtn");

const GEMINI_KEY_STORAGE = "dataInsightGeminiApiKey";
const GEMINI_MODEL = "gemini-2.5-flash";

let current = {
  headers: [],
  rows: [],
  numericColumns: [],
  labelColumn: null,
  analysis: null,
};

const sampleData = `월\t매출\t비용\t신규고객\t전환율
1월\t1200\t700\t38\t3.1
2월\t1420\t830\t45\t3.5
3월\t1580\t910\t51\t3.9
4월\t1490\t880\t48\t3.7
5월\t1810\t980\t60\t4.4
6월\t2050\t1080\t68\t4.8`;

function parseTable(text) {
  const lines = text
    .trim()
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    return { headers: [], rows: [] };
  }

  const delimiter = lines[0].includes("\t") ? "\t" : ",";
  const headers = lines[0].split(delimiter).map((cell) => cell.trim() || "이름 없음");
  const rows = lines.slice(1).map((line) => {
    const cells = line.split(delimiter);
    return headers.reduce((record, header, index) => {
      record[header] = (cells[index] || "").trim();
      return record;
    }, {});
  });

  return { headers, rows };
}

function toNumber(value) {
  if (value === null || value === undefined) return null;
  const cleaned = String(value).replace(/[,%₩$ ]/g, "");
  if (!cleaned) return null;
  const number = Number(cleaned);
  return Number.isFinite(number) ? number : null;
}

function formatNumber(value) {
  if (!Number.isFinite(value)) return "-";
  return new Intl.NumberFormat("ko-KR", {
    maximumFractionDigits: Math.abs(value) < 10 ? 2 : 0,
  }).format(value);
}

function detectColumns(headers, rows) {
  const numericColumns = headers.filter((header) => {
    const values = rows.map((row) => toNumber(row[header])).filter((value) => value !== null);
    return values.length >= Math.max(2, Math.ceil(rows.length * 0.6));
  });
  const labelColumn = headers.find((header) => !numericColumns.includes(header)) || headers[0];
  return { numericColumns, labelColumn };
}

function analyze(headers, rows) {
  const { numericColumns, labelColumn } = detectColumns(headers, rows);
  const columnStats = numericColumns.map((column) => {
    const values = rows.map((row) => toNumber(row[column])).filter((value) => value !== null);
    const total = values.reduce((sum, value) => sum + value, 0);
    const average = values.length ? total / values.length : 0;
    const max = Math.max(...values);
    const min = Math.min(...values);
    const first = values[0] || 0;
    const last = values.at(-1) || 0;
    const changeRate = first ? ((last - first) / Math.abs(first)) * 100 : 0;
    return { column, values, total, average, max, min, changeRate };
  });

  const primary = columnStats[0] || null;
  return { numericColumns, labelColumn, columnStats, primary };
}

function renderMetrics(headers, rows, analysis) {
  const cards = [
    ["행 수", `${rows.length}개`],
    ["컬럼 수", `${headers.length}개`],
    ["숫자 지표", `${analysis.numericColumns.length}개`],
    [
      analysis.primary ? `${analysis.primary.column} 합계` : "합계",
      analysis.primary ? formatNumber(analysis.primary.total) : "-",
    ],
  ];

  metrics.innerHTML = cards
    .map(
      ([label, value]) => `
        <div class="metric-card">
          <span>${label}</span>
          <strong>${value}</strong>
        </div>
      `
    )
    .join("");
}

function renderTable(headers, rows, numericColumns) {
  const bodyRows = rows.slice(0, 40);
  table.innerHTML = `
    <thead>
      <tr>${headers.map((header) => `<th>${escapeHtml(header)}</th>`).join("")}</tr>
    </thead>
    <tbody>
      ${bodyRows
        .map(
          (row) => `
            <tr>
              ${headers
                .map((header) => {
                  const numeric = numericColumns.includes(header);
                  return `<td class="${numeric ? "numeric" : ""}">${escapeHtml(row[header])}</td>`;
                })
                .join("")}
            </tr>
          `
        )
        .join("")}
    </tbody>
  `;
}

function renderMetricOptions(analysis) {
  metricSelect.innerHTML = analysis.numericColumns
    .map((column) => `<option value="${escapeHtml(column)}">${escapeHtml(column)}</option>`)
    .join("");
}

function renderChart(column = metricSelect.value) {
  const { rows, labelColumn } = current;
  const ctx = chartCanvas.getContext("2d");
  const width = chartCanvas.width;
  const height = chartCanvas.height;
  const padding = { top: 34, right: 28, bottom: 68, left: 74 };
  const values = rows.map((row) => toNumber(row[column]) || 0);
  const labels = rows.map((row, index) => row[labelColumn] || `${index + 1}`);
  const max = Math.max(...values, 1);
  const chartWidth = width - padding.left - padding.right;
  const chartHeight = height - padding.top - padding.bottom;
  const gap = 12;
  const barWidth = Math.max(16, (chartWidth - gap * (values.length - 1)) / values.length);

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = "#dfe5ee";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padding.left, padding.top);
  ctx.lineTo(padding.left, height - padding.bottom);
  ctx.lineTo(width - padding.right, height - padding.bottom);
  ctx.stroke();

  ctx.fillStyle = "#172033";
  ctx.font = "700 22px Segoe UI, Arial";
  ctx.fillText(column || "차트", padding.left, 30);

  ctx.font = "13px Segoe UI, Arial";
  ctx.fillStyle = "#778091";
  for (let i = 0; i <= 4; i += 1) {
    const y = padding.top + chartHeight * (i / 4);
    const value = max * (1 - i / 4);
    ctx.strokeStyle = "#eef2f7";
    ctx.beginPath();
    ctx.moveTo(padding.left, y);
    ctx.lineTo(width - padding.right, y);
    ctx.stroke();
    ctx.fillText(formatNumber(value), 12, y + 4);
  }

  values.forEach((value, index) => {
    const x = padding.left + index * (barWidth + gap);
    const barHeight = (value / max) * chartHeight;
    const y = height - padding.bottom - barHeight;

    const gradient = ctx.createLinearGradient(0, y, 0, height - padding.bottom);
    gradient.addColorStop(0, "#246bfe");
    gradient.addColorStop(1, "#0f9f6e");
    ctx.fillStyle = gradient;
    ctx.fillRect(x, y, barWidth, barHeight);

    ctx.fillStyle = "#172033";
    ctx.font = "700 12px Segoe UI, Arial";
    ctx.textAlign = "center";
    ctx.fillText(formatNumber(value), x + barWidth / 2, Math.max(y - 8, 48));

    ctx.save();
    ctx.translate(x + barWidth / 2, height - padding.bottom + 16);
    ctx.rotate(-Math.PI / 7);
    ctx.font = "12px Segoe UI, Arial";
    ctx.fillStyle = "#778091";
    ctx.fillText(String(labels[index]).slice(0, 14), 0, 0);
    ctx.restore();
    ctx.textAlign = "left";
  });
}

function makeReport(analysis) {
  if (!analysis.primary) {
    return "숫자 데이터가 충분하지 않아 보고서를 만들 수 없습니다. 숫자 컬럼이 포함된 표를 붙여넣어 주세요.";
  }

  const best = [...analysis.columnStats].sort((a, b) => Math.abs(b.changeRate) - Math.abs(a.changeRate))[0];
  const lines = [
    "데이터 인사이트 보고서",
    "",
    `분석 대상은 총 ${current.rows.length}개 행과 ${current.headers.length}개 컬럼으로 구성되어 있습니다.`,
    `주요 지표인 '${analysis.primary.column}'의 합계는 ${formatNumber(analysis.primary.total)}, 평균은 ${formatNumber(analysis.primary.average)}입니다.`,
    `최댓값은 ${formatNumber(analysis.primary.max)}, 최솟값은 ${formatNumber(analysis.primary.min)}로 확인됩니다.`,
    "",
    "핵심 인사이트",
    `1. '${analysis.primary.column}'은 첫 값 대비 마지막 값이 ${formatNumber(analysis.primary.changeRate)}% 변화했습니다.`,
    `2. 변화폭이 가장 큰 지표는 '${best.column}'이며 변화율은 ${formatNumber(best.changeRate)}%입니다.`,
    `3. 숫자 지표 ${analysis.numericColumns.length}개를 기준으로 추가 비교 분석이 가능합니다.`,
    "",
    "추천 액션",
    "상승 지표는 원인을 분해해 반복 가능한 요인을 찾고, 하락 지표는 기간별 원인과 비용 구조를 함께 확인하는 것이 좋습니다.",
  ];

  return lines.join("\n");
}

function getGeminiKey() {
  return localStorage.getItem(GEMINI_KEY_STORAGE) || "";
}

function updateApiKeyUi() {
  const hasKey = Boolean(getGeminiKey());
  apiKeyBtn.textContent = hasKey ? "Gemini 키 저장됨" : "Gemini 키";
  apiKeyInput.value = hasKey ? "••••••••••••••••" : "";
}

function buildGeminiPrompt() {
  const compactRows = current.rows.slice(0, 50).map((row) => {
    return current.headers.reduce((record, header) => {
      record[header] = row[header];
      return record;
    }, {});
  });

  return [
    "너는 한국어 데이터 분석 보고서 작성자다.",
    "아래 표 데이터를 보고 짧고 명확한 보고서 초안을 작성해라.",
    "형식은 제목, 핵심 인사이트 3개, 추천 액션 2개로 구성해라.",
    "과장하지 말고 숫자 근거를 포함해라.",
    "",
    `컬럼: ${current.headers.join(", ")}`,
    `데이터: ${JSON.stringify(compactRows)}`,
  ].join("\n");
}

async function generateGeminiReport() {
  const key = getGeminiKey();
  if (!key) {
    apiKeyPanel.hidden = false;
    apiKeyInput.focus();
    parseStatus.textContent = "Gemini API 키를 먼저 저장해주세요.";
    return;
  }

  if (!current.headers.length) {
    runAnalysis();
  }

  geminiBtn.disabled = true;
  geminiBtn.textContent = "생성 중";
  parseStatus.textContent = "Gemini로 보고서 생성 중...";

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": key,
        },
        body: JSON.stringify({
          contents: [
            {
              parts: [{ text: buildGeminiPrompt() }],
            },
          ],
        }),
      }
    );

    const result = await response.json();
    if (!response.ok) {
      throw new Error(result?.error?.message || "Gemini 요청에 실패했습니다.");
    }

    const text = result?.candidates?.[0]?.content?.parts?.map((part) => part.text || "").join("\n").trim();
    if (!text) {
      throw new Error("Gemini 응답에 텍스트가 없습니다.");
    }

    reportOutput.textContent = text;
    parseStatus.textContent = "Gemini 보고서 생성 완료";
  } catch (error) {
    parseStatus.textContent = `Gemini 오류: ${error.message}`;
  } finally {
    geminiBtn.disabled = false;
    geminiBtn.textContent = "Gemini";
  }
}

function runAnalysis() {
  const parsed = parseTable(input.value);
  if (!parsed.headers.length) {
    parseStatus.textContent = "헤더 포함 2줄 이상의 표 데이터를 넣어주세요.";
    return;
  }

  const analysis = analyze(parsed.headers, parsed.rows);
  current = { ...parsed, ...detectColumns(parsed.headers, parsed.rows), analysis };
  parseStatus.textContent = `${parsed.rows.length}행 분석 완료`;

  renderMetrics(parsed.headers, parsed.rows, analysis);
  renderTable(parsed.headers, parsed.rows, analysis.numericColumns);
  renderMetricOptions(analysis);
  reportOutput.textContent = makeReport(analysis);
  renderChart(analysis.numericColumns[0]);
}

function downloadFile(name, type, content) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

function exportXlsx() {
  if (!current.headers.length) return;
  const sheetRows = [current.headers, ...current.rows.map((row) => current.headers.map((header) => row[header]))];
  const sheetData = sheetRows
    .map((row, rowIndex) => {
      const cells = row
        .map((value, columnIndex) => {
          const ref = `${columnName(columnIndex + 1)}${rowIndex + 1}`;
          const number = toNumber(value);
          if (rowIndex > 0 && number !== null) {
            return `<c r="${ref}"><v>${number}</v></c>`;
          }
          return `<c r="${ref}" t="inlineStr"><is><t>${escapeXml(value)}</t></is></c>`;
        })
        .join("");
      return `<row r="${rowIndex + 1}">${cells}</row>`;
    })
    .join("");

  const files = {
    "[Content_Types].xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
</Types>`,
    "_rels/.rels": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`,
    "xl/workbook.xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets><sheet name="Insight Data" sheetId="1" r:id="rId1"/></sheets>
</workbook>`,
    "xl/_rels/workbook.xml.rels": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
</Relationships>`,
    "xl/worksheets/sheet1.xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>${sheetData}</sheetData>
</worksheet>`,
  };

  downloadBinary(
    "data-insight.xlsx",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    createZip(files)
  );
}

function exportWord() {
  const paragraphs = reportOutput.textContent
    .split("\n")
    .map((line) => `<w:p><w:r><w:t xml:space="preserve">${escapeXml(line)}</w:t></w:r></w:p>`)
    .join("");
  const files = {
    "[Content_Types].xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`,
    "_rels/.rels": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`,
    "word/document.xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>${paragraphs}<w:sectPr/></w:body>
</w:document>`,
  };

  downloadBinary(
    "data-insight-report.docx",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    createZip(files)
  );
}

function printReportPdf() {
  const reportText = escapeHtml(reportOutput.textContent || "");
  const chartImage = chartCanvas.toDataURL("image/png");
  const printWindow = window.open("", "_blank");

  if (!printWindow) {
    parseStatus.textContent = "팝업이 차단되어 PDF 창을 열 수 없습니다.";
    return;
  }

  printWindow.document.write(`<!doctype html>
<html lang="ko">
  <head>
    <meta charset="UTF-8" />
    <title>데이터 인사이트 보고서</title>
    <style>
      @page { margin: 18mm; }
      * { box-sizing: border-box; }
      body {
        margin: 0;
        color: #172033;
        font-family: "Malgun Gothic", "Apple SD Gothic Neo", Arial, sans-serif;
        line-height: 1.72;
      }
      h1 { margin: 0 0 20px; font-size: 26px; }
      pre {
        white-space: pre-wrap;
        word-break: keep-all;
        font-family: "Malgun Gothic", "Apple SD Gothic Neo", Arial, sans-serif;
        font-size: 13px;
      }
      img {
        width: 100%;
        max-width: 760px;
        margin: 24px 0;
        border: 1px solid #dfe5ee;
      }
    </style>
  </head>
  <body>
    <h1>데이터 인사이트 보고서</h1>
    <pre>${reportText}</pre>
    <img src="${chartImage}" alt="데이터 차트" />
    <script>
      window.onload = () => {
        window.focus();
        window.print();
      };
    </script>
  </body>
</html>`);
  printWindow.document.close();
}

function downloadBinary(name, type, bytes) {
  const blob = new Blob([bytes], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

function createZip(files) {
  const encoder = new TextEncoder();
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  Object.entries(files).forEach(([name, content]) => {
    const nameBytes = encoder.encode(name);
    const data = encoder.encode(content);
    const crc = crc32(data);
    const local = new Uint8Array(30 + nameBytes.length + data.length);
    const view = new DataView(local.buffer);
    view.setUint32(0, 0x04034b50, true);
    view.setUint16(4, 20, true);
    view.setUint16(6, 0, true);
    view.setUint16(8, 0, true);
    view.setUint32(14, crc, true);
    view.setUint32(18, data.length, true);
    view.setUint32(22, data.length, true);
    view.setUint16(26, nameBytes.length, true);
    local.set(nameBytes, 30);
    local.set(data, 30 + nameBytes.length);
    localParts.push(local);

    const central = new Uint8Array(46 + nameBytes.length);
    const centralView = new DataView(central.buffer);
    centralView.setUint32(0, 0x02014b50, true);
    centralView.setUint16(4, 20, true);
    centralView.setUint16(6, 20, true);
    centralView.setUint16(8, 0, true);
    centralView.setUint16(10, 0, true);
    centralView.setUint32(16, crc, true);
    centralView.setUint32(20, data.length, true);
    centralView.setUint32(24, data.length, true);
    centralView.setUint16(28, nameBytes.length, true);
    centralView.setUint32(42, offset, true);
    central.set(nameBytes, 46);
    centralParts.push(central);

    offset += local.length;
  });

  const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
  const end = new Uint8Array(22);
  const endView = new DataView(end.buffer);
  endView.setUint32(0, 0x06054b50, true);
  endView.setUint16(8, centralParts.length, true);
  endView.setUint16(10, centralParts.length, true);
  endView.setUint32(12, centralSize, true);
  endView.setUint32(16, offset, true);

  return concatBytes([...localParts, ...centralParts, end]);
}

function concatBytes(parts) {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const output = new Uint8Array(total);
  let cursor = 0;
  parts.forEach((part) => {
    output.set(part, cursor);
    cursor += part.length;
  });
  return output;
}

function crc32(bytes) {
  let crc = -1;
  for (let i = 0; i < bytes.length; i += 1) {
    crc = (crc >>> 8) ^ crcTable[(crc ^ bytes[i]) & 0xff];
  }
  return (crc ^ -1) >>> 0;
}

function makeCrcTable() {
  return Array.from({ length: 256 }, (_, index) => {
    let value = index;
    for (let bit = 0; bit < 8; bit += 1) {
      value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }
    return value >>> 0;
  });
}

function columnName(index) {
  let name = "";
  while (index > 0) {
    const modulo = (index - 1) % 26;
    name = String.fromCharCode(65 + modulo) + name;
    index = Math.floor((index - modulo) / 26);
  }
  return name;
}

function escapeXml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

sampleBtn.addEventListener("click", () => {
  input.value = sampleData;
  runAnalysis();
});

apiKeyBtn.addEventListener("click", () => {
  apiKeyPanel.hidden = false;
  apiKeyPanel.scrollIntoView({ behavior: "smooth", block: "center" });
  apiKeyInput.focus();
});

saveApiKeyBtn.addEventListener("click", () => {
  const value = apiKeyInput.value.trim();
  if (!value || value.includes("•")) {
    parseStatus.textContent = "새 Gemini API 키를 입력해주세요.";
    return;
  }

  localStorage.setItem(GEMINI_KEY_STORAGE, value);
  updateApiKeyUi();
  parseStatus.textContent = "Gemini API 키 저장 완료";
});

apiKeyInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    saveApiKeyBtn.click();
  }
});

removeApiKeyBtn.addEventListener("click", () => {
  localStorage.removeItem(GEMINI_KEY_STORAGE);
  updateApiKeyUi();
  parseStatus.textContent = "Gemini API 키 삭제 완료";
});

clearBtn.addEventListener("click", () => {
  input.value = "";
  parseStatus.textContent = "대기 중";
  metrics.innerHTML = "";
  table.innerHTML = "";
  metricSelect.innerHTML = "";
  reportOutput.textContent = "데이터를 붙여넣고 분석하면 여기에 보고서 초안이 생성됩니다.";
  chartCanvas.getContext("2d").clearRect(0, 0, chartCanvas.width, chartCanvas.height);
});

analyzeBtn.addEventListener("click", runAnalysis);
metricSelect.addEventListener("change", () => renderChart(metricSelect.value));
geminiBtn.addEventListener("click", generateGeminiReport);
xlsxBtn.addEventListener("click", exportXlsx);
wordBtn.addEventListener("click", exportWord);
pdfBtn.addEventListener("click", printReportPdf);
copyBtn.addEventListener("click", async () => {
  await navigator.clipboard.writeText(reportOutput.textContent);
  copyBtn.textContent = "복사됨";
  setTimeout(() => {
    copyBtn.textContent = "복사";
  }, 1200);
});

input.value = sampleData;
const crcTable = makeCrcTable();
updateApiKeyUi();
runAnalysis();
