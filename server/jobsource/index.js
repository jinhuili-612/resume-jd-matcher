/**
 * JobSource 的统一边界：实现方只负责把外部岗位数据转换为 JobItem[]。
 * 上层不得依赖 Excel 或任意第三方 API 的原始格式。
 */
export class JobSource {
  async fetch(_filters) {
    throw new Error('JobSource.fetch must be implemented');
  }
}

const cjkPattern = /[一-鿿]/;

function stripParens(value) {
  let normalized = String(value ?? '').trim();
  for (let index = 0; index < 4; index += 1) {
    normalized = normalized.replace(/[（(【\[][^（()）【\]\[]*[）)】\]]/g, '');
  }
  return normalized;
}

// 与 job radar/dedup_normalize.py 的 norm_job 保持一致。
export function normalizeJobTitle(value) {
  return stripParens(value).replace(/[\s\-·:：/,，、|]+/g, '').toLowerCase();
}

// 与 job radar/dedup_normalize.py 的 norm_company 保持一致。
export function normalizeCompany(value) {
  let normalized = stripParens(value);
  if (cjkPattern.test(normalized)) normalized = normalized.replace(/[A-Za-z0-9]/g, '');
  return normalized.replace(/[\s\-·./&,，、|]+/g, '').toLowerCase();
}

export function createJobKey(title, company) {
  return `${normalizeJobTitle(title)}␟${normalizeCompany(company)}`;
}
