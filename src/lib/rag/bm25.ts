// BM25 implementation — Okapi BM25 ranking function
// Parameters from Robertson et al. (recommended defaults)
const K1 = 1.5  // term frequency saturation
const B = 0.75  // document length normalization

// Stop words that add no retrieval signal in the mutual fund domain
const STOP_WORDS = new Set([
  'the', 'a', 'an', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
  'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'shall', 'should',
  'may', 'might', 'must', 'can', 'could', 'of', 'in', 'to', 'for', 'on', 'at',
  'by', 'from', 'with', 'about', 'as', 'or', 'but', 'not', 'this', 'that',
  'these', 'those', 'it', 'its', 'i', 'me', 'my', 'we', 'our', 'you', 'your',
  'he', 'she', 'they', 'them', 'their', 'what', 'which', 'who', 'whom', 'how',
  'when', 'where', 'why', 'all', 'any', 'both', 'each', 'few', 'more', 'most',
  'no', 'nor', 'so', 'such', 'than', 'then', 'there', 'very',
])

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .split(/\s+/)
    .filter(t => t.length >= 2 && !STOP_WORDS.has(t))
}

export class BM25 {
  private readonly idf: Map<string, number>
  private readonly termFreqs: Map<string, number>[]
  private readonly docLengths: number[]
  private readonly avgDocLength: number
  private readonly docCount: number

  constructor(docs: string[]) {
    this.docCount = docs.length
    const tokenized = docs.map(tokenize)
    this.docLengths = tokenized.map(t => t.length)

    const total = this.docLengths.reduce((s, n) => s + n, 0)
    this.avgDocLength = this.docCount > 0 ? total / this.docCount : 1

    // Build term frequencies per document
    this.termFreqs = tokenized.map(tokens => {
      const freq = new Map<string, number>()
      for (const t of tokens) freq.set(t, (freq.get(t) ?? 0) + 1)
      return freq
    })

    // Build document frequencies
    const df = new Map<string, number>()
    for (const tokens of tokenized) {
      for (const t of new Set(tokens)) {
        df.set(t, (df.get(t) ?? 0) + 1)
      }
    }

    // Compute IDF for each term
    const N = this.docCount
    this.idf = new Map()
    for (const [term, dfVal] of df) {
      // Smooth IDF to avoid negative values for very frequent terms
      this.idf.set(term, Math.log((N - dfVal + 0.5) / (dfVal + 0.5) + 1))
    }
  }

  /** BM25 score for a single document index */
  score(query: string, docIndex: number): number {
    if (docIndex < 0 || docIndex >= this.docCount) return 0

    const queryTerms = tokenize(query)
    const freq = this.termFreqs[docIndex]
    const docLen = this.docLengths[docIndex]
    const normFactor = 1 - B + B * (docLen / this.avgDocLength)

    let score = 0
    for (const term of queryTerms) {
      const tf = freq.get(term) ?? 0
      if (tf === 0) continue
      const idf = this.idf.get(term) ?? 0
      score += idf * (tf * (K1 + 1)) / (tf + K1 * normFactor)
    }

    return score
  }

  /** BM25 scores for all documents */
  scoreAll(query: string): number[] {
    return Array.from({ length: this.docCount }, (_, i) => this.score(query, i))
  }

  /** Normalise an array of raw BM25 scores to [0, 1] */
  static normalize(scores: number[]): number[] {
    const max = Math.max(...scores, Number.EPSILON)
    return scores.map(s => s / max)
  }
}
