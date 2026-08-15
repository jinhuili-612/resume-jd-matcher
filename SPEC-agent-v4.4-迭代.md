# SPEC-agent v4.4 迭代增补 — 分析历史 + 收藏联动 + 岗位详情聚合

> 追加到 SPEC-agent.md 之后。确立求职动线:待投筛选 → 去匹配(每次自动存历史)→ 收藏(全局单一标记)→ 改材料/投递 → 标记已投进"进行中"。
> 更新日期:2026-08-15

---

## 动线(目标态)
1. **待投 → 筛选 → 导出快照**:在待投里筛(方向/城市/外资/关键词)。筛选只是视图,**不写回原 Excel**;可导出新 Excel `岗位列_YYYYMMDD.xlsx`。
2. **去匹配 →(改材料/直接投)→ 可二次匹配 → 收藏**:每次匹配**自动存进该岗匹配历史**;收藏是该岗(jobKey)上的**单一标记**,任意处点收藏都作用于同一岗;点进收藏/匹配历史的岗,能列表直接看历次匹配输出 + 生成的材料。
3. **投递(本人)→ 标记已投 → 进"进行中"**。

---

## v4.4-1 JobRecord 增加"分析历史"(每次匹配自动留痕)

- `JobRecord` 新增 `analysisHistory: []`,每完成一次匹配分析 **append 一条**:
```json
{
  "at": "ISO",
  "resumeId": "所用简历 id", "resumeName": "所用简历名",
  "matchScore": 0,
  "matchDetail": { "skills":0,"experience":0,"keywords":0,"education":0 },
  "summary": "一句话总评",
  "output": { /* 首页那套完整输出:四模块点评/缺失关键词/改写建议/学习路径等,原样存 */ }
}
```
- `matchScore` / `analyzedAt` 顶层字段 = **最近一次**(便于列表列显示与排序);完整历次在 `analysisHistory`。
- 支持**二次匹配**:同一 jobKey 再匹配即再 append,不覆盖旧条。

## v4.4-2 收藏统一联动 + 移除首页收藏按钮

- 收藏 = `JobRecord.favorited`(按 jobKey),**唯一真相**。在待投/匹配历史/岗位详情任意处点收藏,都是给同一 jobKey 置 favorited=true(再点取消)。收藏板块即 favorited==true 的视图。
- **移除首页(匹配分析页)的"收藏"按钮**:因每次匹配已自动进匹配历史,无需再手动收藏留痕;收藏动作统一从面板/详情走。
- 兼容:历史 favorites.json 已在 v42-4 迁入 records,不再单独维护。

## v4.4-3 岗位详情聚合视图(点进一个岗看到全部)

- 从 匹配历史 / 收藏 / 进行中 点一个岗 → 打开**岗位详情**,聚合展示(都以列表/区块直接可见):
  - 基本信息(名称可编辑、公司、城市、外资、链接、当前 stage、是否收藏)
  - **匹配历史列表**:`analysisHistory` 每条一行(时间/所用简历/总分),点开看该次完整输出;可「再次匹配」(去首页,携带 jobKey)。
  - **申请材料列表**:该 jobKey 关联的 ApplicationDraft(GET /api/drafts?jobKey=),可查看/编辑/复制/删除,或「生成新材料」(去生成页)。
  - 操作:收藏/取消收藏、标记已投/推进阶段、移出追踪。
- 接口:`GET /api/records/:jobKey` 返回单条完整记录(含 analysisHistory);`GET /api/drafts?jobKey=` 返回该岗草稿。

## v4.4-4 待投筛选导出快照(不动底表)

- 待投筛选/搜索只作用于**当前视图**;**app 绝不写回雷达原 Excel**,不做跨 sheet 转移同步。
- 「导出」= 把**当前筛选后的待投结果**导出为新 Excel,文件名 `岗位列_YYYYMMDD.xlsx`(日期=导出当天);列沿用现有导出列。
- 接口:`GET /api/export` 支持按当前筛选条件导出(或前端把筛选后的集合传给导出),返回该命名的文件。

## v4.4-5 产品化预留:in-app 筛选/入选(勿现在做)

- 面向产品用户(无个人 Excel 流程)时,需要 app 内「勾选一批 → 存成清单/入选集」的筛选步骤 = 持久选中集。
- 走岗位源接口的**产品实现**,列入 P1/P2,**现在个人模式不做**(个人筛选仍在 Excel 完成,app 只读「已筛选」sheet)。

---

## Codex 任务(一次一个,带验收,单独 commit)

### 任务 v44-1:JobRecord 分析历史 + 单岗详情接口(后端)
- `JobRecord` 加 `analysisHistory[]`;匹配分析完成的 upsert 钩子改为**append 一条**(时间/resumeId/resumeName/matchScore/matchDetail/summary/完整 output),并同步刷新顶层 matchScore/analyzedAt=最近一次。二次匹配再 append 不覆盖。
- 新增 `GET /api/records/:jobKey` 返回单条完整记录(含 analysisHistory);`GET /api/drafts?jobKey=` 支持按 jobKey 过滤。
- **验收**:对同一岗匹配两次,`GET /api/records/:jobKey` 的 analysisHistory 有 2 条、顶层 matchScore=最新那次;drafts?jobKey= 只回该岗草稿;重启后都在。做完单独 commit。

### 任务 v44-2:待投筛选导出快照(后端+前端接线)
- 「导出」导出**当前筛选后的待投集合**为新 Excel,文件名 `岗位列_YYYYMMDD.xlsx`;不写回原 Excel。
- **验收**:待投筛一批后点导出,得到 `岗位列_今日日期.xlsx`,内容=筛选后的岗位;原雷达 Excel 未被修改。做完单独 commit。

### 任务 v44-3:岗位详情聚合视图 + 收藏联动 + 移除首页收藏(前端)
- 从 匹配历史/收藏/进行中 点岗 → 岗位详情页:基本信息(名称可编辑)+ 匹配历史列表(点开看完整输出、可「再次匹配」携带 jobKey 去首页)+ 申请材料列表(GET /api/drafts?jobKey=,可查看/编辑/复制/删除/生成新材料)+ 操作(收藏/取消、标已投/推进、移出追踪)。
- 收藏统一:任意处点收藏都 PATCH 同一 jobKey 的 favorited;收藏板块随之更新。
- **移除首页匹配分析页的"收藏"按钮**。
- **验收**:点一个匹配过的岗进详情,能看到历次匹配列表(可展开看完整输出、可再次匹配)和该岗材料列表;在详情/待投/匹配历史任一处收藏都联动一致;首页已无收藏按钮。做完单独 commit。

---

## 顺序与提醒
- 顺序:v44-1(后端历史/详情接口)→ v44-2(导出)→ v44-3(前端详情聚合)。
- 改 server/ 必 `lsof -ti:3000 | xargs kill -9` 再启;改 public/ 刷新浏览器。
- 字段名以 v4 §2 + 各迭代节为准;JobRecord 持续演进,analysisHistory 只增不覆盖。
