import zlib from 'node:zlib';

export class AiConfigError extends Error {
  constructor(message, code = 'AI_KEY_REQUIRED', statusCode = 400) {
    super(message);
    this.name = 'AiConfigError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

export function maskApiKey(rawKey) {
  const key = String(rawKey || '').trim();
  if (!key) return '';
  if (key.length <= 10) return `${key.slice(0, 2)}***${key.slice(-2)}`;
  return `${key.slice(0, 6)}...${key.slice(-4)}`;
}

export function normalizeAiConfig(raw = {}) {
  const envGemini = String(process.env.GEMINI_API_KEY || '').trim();
  const envOpenAi = String(process.env.OPENAI_API_KEY || '').trim();
  const provider = raw?.provider === 'openai' ? 'openai' : raw?.provider === 'gemini' ? 'gemini' : envOpenAi && !envGemini ? 'openai' : 'gemini';
  const defaultModel = provider === 'openai' ? 'gpt-4o-mini' : 'gemini-2.5-flash';
  const model = String(raw?.model || '').trim() || defaultModel;
  const savedKey = String(raw?.apiKey || '').trim();
  const envFallback = provider === 'openai' ? envOpenAi : envGemini;
  const apiKey = savedKey || envFallback;
  return {
    provider,
    model,
    apiKey,
    hasSavedKey: Boolean(savedKey),
    hasEnvKey: Boolean(envFallback),
    updatedAt: raw?.updatedAt || '',
    updatedBy: raw?.updatedBy || '',
  };
}

export function assertConfiguredAi(config) {
  const normalized = normalizeAiConfig(config);
  if (!normalized.apiKey) {
    throw new AiConfigError(
      'Chưa cấu hình Gemini hoặc OpenAI API Key. Vui lòng liên hệ IT Admin cấu hình tại /admin (Bảo mật & AI) trước khi chạy phân tích AI.',
      'AI_KEY_REQUIRED',
      400
    );
  }
  return normalized;
}

export function extractJsonObject(rawText) {
  const text = String(rawText || '').trim();
  if (!text) return {};
  const fenceMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenceMatch ? fenceMatch[1].trim() : text;
  try {
    return JSON.parse(candidate);
  } catch {
    const start = candidate.indexOf('{');
    const end = candidate.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(candidate.slice(start, end + 1));
    }
    throw new Error('AI trả về định dạng không phải JSON hợp lệ.');
  }
}

/**
 * Trích xuất text cơ bản từ file DOCX (word/document.xml) mà không cần thư viện ngoài.
 */
function extractDocxText(buffer) {
  try {
    let offset = 0;
    while (offset + 30 < buffer.length) {
      if (buffer.readUInt32LE(offset) !== 0x04034b50) {
        offset += 1;
        continue;
      }
      const compressionMethod = buffer.readUInt16LE(offset + 8);
      const compressedSize = buffer.readUInt32LE(offset + 18);
      const fileNameLen = buffer.readUInt16LE(offset + 26);
      const extraLen = buffer.readUInt16LE(offset + 28);
      const nameStart = offset + 30;
      const fileName = buffer.subarray(nameStart, nameStart + fileNameLen).toString('utf8');
      const dataStart = nameStart + fileNameLen + extraLen;
      const dataEnd = compressedSize > 0 ? dataStart + compressedSize : buffer.length;
      if (fileName === 'word/document.xml') {
        const slice = buffer.subarray(dataStart, dataEnd);
        const xmlBuf = compressionMethod === 8 ? zlib.inflateRawSync(slice) : slice;
        const xmlStr = xmlBuf.toString('utf8');
        return xmlStr
          .replace(/<w:p[^>]*>/g, '\n')
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
      }
      offset = Math.max(offset + 1, dataEnd);
    }
  } catch {
    // ignore zip parse failures
  }
  return '';
}

export function extractDocumentTextFromBuffer(buffer, ext, fallbackText = '') {
  if (!buffer || buffer.length === 0) return String(fallbackText || '').trim();
  const cleanExt = String(ext || '').toLowerCase();
  if (cleanExt === '.txt' || cleanExt === '.md' || cleanExt === '.csv') {
    return `${buffer.toString('utf8')}\n${fallbackText || ''}`.trim();
  }
  if (cleanExt === '.docx') {
    const docText = extractDocxText(buffer);
    return `${docText}\n${fallbackText || ''}`.trim();
  }
  if (cleanExt === '.pdf') {
    const raw = buffer.toString('latin1');
    const readable = raw
      .replace(/[^\x20-\x7E\r\n]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 6000);
    return `${fallbackText || ''}\n${readable}`.trim();
  }
  return String(fallbackText || '').trim();
}

async function callJsonLlm({
  config,
  systemInstruction,
  prompt,
  inlineParts = [],
  fetchImpl = fetch,
}) {
  const cfg = assertConfiguredAi(config);

  if (cfg.provider === 'gemini') {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cfg.model)}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`;
    const parts = [{ text: prompt }];
    for (const part of inlineParts) {
      if (part?.dataBase64 && part?.mimeType) {
        parts.push({
          inlineData: {
            mimeType: part.mimeType,
            data: part.dataBase64,
          },
        });
      }
    }
    const res = await fetchImpl(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemInstruction }] },
        contents: [{ role: 'user', parts }],
        generationConfig: {
          temperature: 0.2,
          responseMimeType: 'application/json',
        },
      }),
    });
    const payload = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = payload?.error?.message || `Gemini API lỗi HTTP ${res.status}`;
      throw new AiConfigError(msg, 'AI_PROVIDER_ERROR', 502);
    }
    const text = payload?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('\n') || '';
    return extractJsonObject(text);
  }

  // OpenAI Chat Completions JSON mode
  const res = await fetchImpl('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cfg.apiKey}`,
    },
    body: JSON.stringify({
      model: cfg.model,
      temperature: 0.2,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: systemInstruction },
        { role: 'user', content: prompt },
      ],
    }),
  });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = payload?.error?.message || `OpenAI API lỗi HTTP ${res.status}`;
    throw new AiConfigError(msg, 'AI_PROVIDER_ERROR', 502);
  }
  const text = payload?.choices?.[0]?.message?.content || '';
  return extractJsonObject(text);
}

async function transcribeAudioWithOpenAi({ config, audioBuffer, mimeType, fileName, fetchImpl = fetch }) {
  const form = new FormData();
  const blob = new Blob([audioBuffer], { type: mimeType || 'audio/webm' });
  form.append('file', blob, fileName || 'meeting-audio.webm');
  form.append('model', 'whisper-1');
  form.append('language', 'vi');
  const res = await fetchImpl('https://api.openai.com/v1/audio/transcriptions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${config.apiKey}` },
    body: form,
  });
  if (!res.ok) return '';
  const data = await res.json().catch(() => ({}));
  return String(data?.text || '').trim();
}

export async function testAiConnection({ config, fetchImpl = fetch }) {
  const started = Date.now();
  const result = await callJsonLlm({
    config,
    systemInstruction: 'Bạn là trợ lý kiểm tra kết nối hệ thống. Luôn trả về JSON.',
    prompt: 'Trả về JSON {"ok": true, "greeting": "Kết nối AI thành công"}',
    fetchImpl,
  });
  return {
    ok: Boolean(result?.ok ?? true),
    latencyMs: Date.now() - started,
    message: String(result?.greeting || 'Kết nối AI thành công'),
  };
}

function matchEmployeeByName(name, employees = []) {
  const needle = String(name || '').trim().toLowerCase();
  if (!needle) return undefined;
  return (
    employees.find((e) => e.name.toLowerCase() === needle) ||
    employees.find((e) => e.name.toLowerCase().includes(needle)) ||
    employees.find((e) => needle.includes(e.name.toLowerCase().split(' ').slice(-1)[0] || ''))
  );
}

export async function analyzeMeetingWithAi({
  config,
  meeting,
  employees = [],
  audioBuffer = null,
  audioMimeType = '',
  audioFileName = '',
  fetchImpl = fetch,
}) {
  const cfg = assertConfiguredAi(config);
  let audioTranscript = '';
  const inlineParts = [];
  if (audioBuffer && audioBuffer.length > 0) {
    if (cfg.provider === 'gemini') {
      inlineParts.push({
        mimeType: audioMimeType || 'audio/webm',
        dataBase64: audioBuffer.toString('base64'),
      });
    } else if (cfg.provider === 'openai') {
      audioTranscript = await transcribeAudioWithOpenAi({
        config: cfg,
        audioBuffer,
        mimeType: audioMimeType,
        fileName: audioFileName,
        fetchImpl,
      });
    }
  }

  const linesText = (meeting?.transcriptLines || [])
    .map((l) => `[${l.timestamp || '00:00'}] ${l.speakerName || 'Thành viên'}: ${l.text}`)
    .join('\n');
  const participantNames = employees
    .filter((e) => (meeting?.participantIds || []).includes(e.id))
    .map((e) => `${e.name} (${e.role})`)
    .join(', ');

  const prompt = `Phân tích cuộc họp tiếng Việt dưới đây và trả về JSON chuẩn:
Tiêu đề cuộc họp: ${meeting?.title || ''}
Ngày họp: ${meeting?.date || ''}
Thành viên tham gia: ${participantNames || employees.slice(0, 8).map((e) => e.name).join(', ')}
${audioTranscript ? `Nội dung audio gỡ băng:\n${audioTranscript}\n` : ''}
Transcript chi tiết:
${linesText || '(Hãy gỡ băng tệp âm thanh đính kèm nếu có)'}

Yêu cầu JSON trả về đúng schema:
{
  "transcriptAdditions": [{"speakerName": "Tên người nói", "timestamp": "00:00", "text": "Lời phát biểu nếu có audio"}],
  "summary": "Tóm tắt điều hành súc tích bằng tiếng Việt (3-5 câu)",
  "decisions": ["Quyết định 1", "Quyết định 2"],
  "actionItems": [
    {
      "title": "Tên đầu việc cụ thể",
      "assigneeName": "Tên người phụ trách phù hợp trong danh sách tham gia",
      "deadline": "YYYY-MM-DD",
      "priority": "urgent | high | medium | low"
    }
  ]
}`;

  const raw = await callJsonLlm({
    config: cfg,
    systemInstruction:
      'Bạn là AI Meeting Assistant chuyên nghiệp của 1Tech Workplace. Luôn phân tích chính xác bằng tiếng Việt và trả về đúng JSON hợp lệ.',
    prompt,
    inlineParts,
    fetchImpl,
  });

  const validPriorities = new Set(['urgent', 'high', 'medium', 'low']);
  const actionItems = Array.isArray(raw?.actionItems)
    ? raw.actionItems.map((item, idx) => {
        const matchedEmp = matchEmployeeByName(item?.assigneeName, employees);
        const prio = validPriorities.has(item?.priority) ? item.priority : 'medium';
        return {
          id: `mai-${Date.now()}-${idx + 1}`,
          title: String(item?.title || `Action Item #${idx + 1}`).trim(),
          assigneeId: matchedEmp?.id,
          deadline: String(item?.deadline || meeting?.date || '').slice(0, 10),
          priority: prio,
          selected: true,
        };
      })
    : [];

  const transcriptAdditions = Array.isArray(raw?.transcriptAdditions)
    ? raw.transcriptAdditions
        .filter((l) => l && l.text)
        .map((l, idx) => {
          const matchedEmp = matchEmployeeByName(l.speakerName, employees);
          return {
            id: `trl-ai-${Date.now()}-${idx}`,
            speakerId: matchedEmp?.id,
            speakerName: String(l.speakerName || matchedEmp?.name || 'Thành viên').trim(),
            timestamp: String(l.timestamp || meeting?.startTime || '09:00'),
            text: String(l.text || '').trim(),
          };
        })
    : [];

  return {
    providerUsed: `${cfg.provider}:${cfg.model}`,
    summary: String(raw?.summary || '').trim(),
    decisions: Array.isArray(raw?.decisions) ? raw.decisions.map((d) => String(d).trim()).filter(Boolean) : [],
    actionItems,
    transcriptAdditions,
  };
}

export async function generateJobDescriptionWithAi({ config, input, fetchImpl = fetch }) {
  const cfg = assertConfiguredAi(config);
  const prompt = `Tạo JD chuẩn doanh nghiệp công nghệ bằng tiếng Việt:
- Vị trí: ${input?.title || ''}
- Phòng ban: ${input?.department || ''}
- Cấp bậc: ${input?.level || 'Middle'}
- Kỹ năng mong muốn: ${input?.skillsHint || ''}
- Ghi chú thêm: ${input?.extraNotes || ''}

Trả về đúng JSON:
{
  "description": "Mô tả trách nhiệm công việc rõ ràng theo gạch đầu dòng",
  "requirements": "Yêu cầu năng lực và kinh nghiệm",
  "benefits": "Quyền lợi và đãi ngộ hấp dẫn",
  "requiredSkills": ["Kỹ năng bắt buộc 1", "Kỹ năng 2"],
  "preferredSkills": ["Kỹ năng ưu tiên 1"]
}`;

  const raw = await callJsonLlm({
    config: cfg,
    systemInstruction: 'Bạn là Chuyên gia Tuyển dụng AI (1AI Talent) của 1Tech Workplace. Luôn trả về JSON tiếng Việt chuẩn.',
    prompt,
    fetchImpl,
  });

  return {
    providerUsed: `${cfg.provider}:${cfg.model}`,
    description: String(raw?.description || '').trim(),
    requirements: String(raw?.requirements || '').trim(),
    benefits: String(raw?.benefits || '').trim(),
    requiredSkills: Array.isArray(raw?.requiredSkills) ? raw.requiredSkills.map(String) : [],
    preferredSkills: Array.isArray(raw?.preferredSkills) ? raw.preferredSkills.map(String) : [],
  };
}

export async function screenCandidateCvWithAi({
  config,
  job,
  candidate,
  cvBuffer = null,
  cvMimeType = '',
  cvExt = '',
  fetchImpl = fetch,
}) {
  const cfg = assertConfiguredAi(config);
  const inlineParts = [];
  if (cvBuffer && cfg.provider === 'gemini' && cvMimeType === 'application/pdf') {
    inlineParts.push({ mimeType: 'application/pdf', dataBase64: cvBuffer.toString('base64') });
  }
  const extractedText = cvBuffer
    ? extractDocumentTextFromBuffer(cvBuffer, cvExt, candidate?.cvText || '')
    : String(candidate?.cvText || '');

  const prompt = `Sàng lọc CV ứng viên so với JD:
--- JD ---
Vị trí: ${job?.title || ''}
Cấp bậc: ${job?.level || ''}
Kỹ năng bắt buộc: ${(job?.requiredSkills || []).join(', ')}
Kỹ năng ưu tiên: ${(job?.preferredSkills || []).join(', ')}
Mô tả: ${job?.description || ''}
Yêu cầu: ${job?.requirements || ''}

--- HỒ SƠ ỨNG VIÊN ---
Họ tên: ${candidate?.name || ''}
Nội dung CV:
${extractedText || '(Xem tệp PDF đính kèm)'}

Trả về đúng JSON:
{
  "matchScore": 0-100,
  "matchedSkills": ["Kỹ năng đạt từ CV"],
  "missingSkills": ["Kỹ năng yêu cầu của JD chưa thấy trong CV"],
  "evaluation": "Nhận xét chi tiết 2-4 câu về mức độ phù hợp, điểm mạnh & rủi ro"
}`;

  const raw = await callJsonLlm({
    config: cfg,
    systemInstruction:
      'Bạn là 1AI Talent Reviewer chấm điểm CV khách quan dựa trên bằng chứng thực tế trong CV so với JD. Trả JSON chuẩn.',
    prompt,
    inlineParts,
    fetchImpl,
  });

  const numericScore = Number(raw?.matchScore);
  const matchScore = Number.isFinite(numericScore) ? Math.max(0, Math.min(100, Math.round(numericScore))) : 0;

  return {
    providerUsed: `${cfg.provider}:${cfg.model}`,
    matchScore,
    matchedSkills: Array.isArray(raw?.matchedSkills) ? raw.matchedSkills.map(String) : [],
    missingSkills: Array.isArray(raw?.missingSkills) ? raw.missingSkills.map(String) : [],
    evaluation: String(raw?.evaluation || '').trim(),
  };
}

export async function draftRecruitmentEmailWithAi({
  config,
  templateType,
  job,
  candidate,
  interview = null,
  companyName = '1Tech Workplace',
  fetchImpl = fetch,
}) {
  const cfg = assertConfiguredAi(config);
  const typeLabel =
    templateType === 'offer'
      ? 'Thư mời nhận việc (Offer Letter)'
      : templateType === 'reject'
        ? 'Thư cảm ơn và thông báo chưa phù hợp'
        : 'Thư mời phỏng vấn';

  const prompt = `Soạn Email tuyển dụng cá nhân hóa bằng tiếng Việt chuyên nghiệp, lịch sự:
- Loại thư: ${typeLabel}
- Công ty: ${companyName}
- Ứng viên: ${candidate?.name || ''}
- Vị trí ứng tuyển: ${job?.title || ''} (${job?.department || ''})
- Điểm mạnh CV đã ghi nhận: ${(candidate?.matchedSkills || []).join(', ') || 'Không có ghi chú thêm'}
${interview ? `- Lịch phỏng vấn: ${interview.scheduledAt} (${interview.mode === 'online' ? 'Online' : 'Trực tiếp'} tại ${interview.locationOrLink})` : ''}

Trả về đúng JSON:
{
  "subject": "Tiêu đề email rõ ràng",
  "body": "Nội dung email hoàn chỉnh, có xuống dòng rõ ràng"
}`;

  const raw = await callJsonLlm({
    config: cfg,
    systemInstruction: 'Bạn là Trợ lý Nhân sự AI viết email tuyển dụng chân thành, chuyên nghiệp. Trả JSON chuẩn.',
    prompt,
    fetchImpl,
  });

  return {
    providerUsed: `${cfg.provider}:${cfg.model}`,
    subject: String(raw?.subject || '').trim(),
    body: String(raw?.body || '').trim(),
  };
}

export async function summarizeInterviewWithAi({ config, job, candidate, rawNotes, fetchImpl = fetch }) {
  const cfg = assertConfiguredAi(config);
  const prompt = `Tóm tắt đánh giá phỏng vấn bằng tiếng Việt:
- Vị trí: ${job?.title || ''}
- Ứng viên: ${candidate?.name || ''}
- Ghi chú buổi phỏng vấn:
${rawNotes || ''}

Trả về đúng JSON:
{
  "summary": "Tóm tắt năng lực chuyên môn, thái độ và điểm lưu ý sau phỏng vấn",
  "recommendation": "Đề xuất bước tiếp theo (Offer / Vòng tiếp / Từ chối)"
}`;

  const raw = await callJsonLlm({
    config: cfg,
    systemInstruction: 'Bạn là 1AI Talent tóm tắt biên bản phỏng vấn súc tích, chính xác. Trả JSON chuẩn.',
    prompt,
    fetchImpl,
  });

  return {
    providerUsed: `${cfg.provider}:${cfg.model}`,
    summary: String(raw?.summary || '').trim(),
    recommendation: String(raw?.recommendation || '').trim(),
  };
}
