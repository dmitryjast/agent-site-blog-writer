// Public API of the agent: the host application imports only from here (see STRUCTURE.md).
// Evals and examples may import a part directly to measure it on its own.

export { planQueries } from './writer/research/planQueries'
export type { PlannedQuery } from './writer/research/planQueries'
export { searchNews } from './writer/research/searchNews'
export type { ResearchConfig, ResearchInput, ResearchResult } from './writer/research/searchNews'
export { choosePages, findOriginals } from './writer/research/findOriginals'
export type { Findings, NewsSource } from './writer/research/findings'
export type { SourceKind, WatchedSource } from './writer/research/watchlist'

export { suggestTopics } from './writer/topics/suggestTopics'
export type {
  BlogCategory,
  BlogPost,
  EarlierIdea,
  SuggestConfig,
  SuggestInput,
  SuggestResult,
} from './writer/topics/suggestTopics'
export type { Topic } from './writer/topics/schema'
export type { RejectedTopic } from './writer/topics/checkTopics'

export { readPage } from './writer/facts/readPage'
export type { PageText } from './writer/facts/readPage'
export { collectFacts } from './writer/facts/collectFacts'
export type { Fact, FactsInput, FactsResult } from './writer/facts/collectFacts'

export { produceArticle, reviseArticle, withAddresses } from './writer/produceArticle'
export type { ProducedArticle } from './writer/produceArticle'
export type { Article } from './writer/article/schema'
export type { Brief } from './writer/article/prompt'
export type { SitePage } from './writer/article/links'
export type { Finding } from './writer/review/reviewArticle'

export { translateArticle } from './writer/translation/translateArticle'
export type { TranslationInput, TranslationResult } from './writer/translation/translateArticle'

export { drawPattern } from './writer/cover/drawPattern'
export type { PatternColors } from './writer/cover/drawPattern'
export { PhotoError, preparePhoto } from './writer/cover/preparePhoto'
export { describePhoto } from './writer/cover/describePhoto'
export type { AltText } from './writer/cover/describePhoto'
export { suggestPicture } from './writer/cover/suggestPicture'
export { generatePicture, PICTURE_MODEL, USD_PER_PICTURE } from './writer/cover/generatePicture'

// Models (shared)
export { getModel } from './providers/model'
export type { AiConfig, AiProvider } from './providers/model'
export { AI_MODELS, DEFAULT_MODEL, findModel, estimateCostUsd } from './providers/pricing'
export type { AiModel, AiModelId } from './providers/pricing'
export { addUsage } from './providers/usage'

// Network (shared): every request to an address that comes from outside
export {
  safeFetch,
  safeLookup,
  assertPublicUrl,
  isPublicIp,
  BlockedUrlError,
} from './net/safeFetch'
export type { SafeFetchOptions, SafeFetchResult } from './net/safeFetch'
