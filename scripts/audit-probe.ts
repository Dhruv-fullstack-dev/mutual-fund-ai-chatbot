import { classifyQuery } from '@/lib/rag/query-classifier'
import { FundNameResolver } from '@/lib/rag/fund-name-resolver'
import { BM25, tokenize } from '@/lib/rag/bm25'

console.log("=== QUERY CLASSIFICATION AUDIT ===")
const queries = [
  { q: "What is SBI Bluechip Fund?", expected: "mutual_fund_query" },
  { q: "Hi", expected: "greeting" },
  { q: "What is its expense ratio?", expected: "follow_up" },
  { q: "Who won IPL?", expected: "out_of_domain" },
  { q: "Write Python code", expected: "out_of_domain" },
  { q: "What is the NAV of HDFC Mid Cap Fund?", expected: "mutual_fund_query" },
  { q: "Who manages Aditya Birla Large Cap Fund?", expected: "mutual_fund_query" },
  { q: "What are the top holdings?", expected: "mutual_fund_query" },
  { q: "What is the investment objective?", expected: "mutual_fund_query" },
  { q: "What is the risk level?", expected: "mutual_fund_query" },
  { q: "What about returns?", expected: "follow_up" },
  { q: "And the expense ratio?", expected: "follow_up" },
  { q: "Can you write a for loop in JavaScript?", expected: "out_of_domain" },
  { q: "What is the Sensex today?", expected: "mutual_fund_query" },
  { q: "Tell me about SBI Bluechip Fund", expected: "mutual_fund_query" },
]

let correct = 0
for (const { q, expected } of queries) {
  const r = classifyQuery(q)
  const ok = r.type === expected
  if (ok) correct++
  console.log(`  ${ok ? "✓" : "✗"} "${q}"`)
  console.log(`    expected=${expected} got=${r.type} (conf=${r.confidence.toFixed(2)}, fund=${r.detected_fund_name ?? 'null'}, section=${r.detected_section_type ?? 'null'})`)
}
console.log(`\nAccuracy: ${correct}/${queries.length} (${(correct/queries.length*100).toFixed(0)}%)`)

console.log("\n=== FUND NAME RESOLUTION AUDIT ===")
const resolver = new FundNameResolver()
const fundTests = [
  { input: "SBI Bluechip", expected: "SBI Bluechip Fund" },
  { input: "SBI Bluechip Fund", expected: "SBI Bluechip Fund" },
  { input: "SBI Bluechip Direct Plan", expected: "SBI Bluechip Fund" },
  { input: "SBI Blue Chip", expected: "SBI Bluechip Fund" },
  { input: "Aditya Birla Large Cap", expected: "Aditya Birla Sun Life Large Cap Fund" },
  { input: "Aditya Birla Large Cap Fund", expected: "Aditya Birla Sun Life Large Cap Fund" },
  { input: "Aditya Birla Large Cap Direct Plan", expected: "Aditya Birla Sun Life Large Cap Fund" },
  { input: "ABSL Large Cap", expected: "Aditya Birla Sun Life Large Cap Fund" },
  { input: "HDFC Mid Cap", expected: "HDFC Mid Cap Opportunities Fund" },
  { input: "Parag Parikh Flexi Cap", expected: "Parag Parikh Flexi Cap Fund" },
  { input: "XYZ Unknown Fund ABCDEF", expected: null },
]

let resolveCorrect = 0
const failed: string[] = []
for (const { input, expected } of fundTests) {
  const r = resolver.resolve(input)
  const got = r?.canonical_name ?? null
  const ok = got === expected
  if (ok) resolveCorrect++
  else failed.push(input)
  console.log(`  ${ok ? "✓" : "✗"} "${input}"`)
  console.log(`    expected="${expected}" got="${got}" (conf=${r?.match_confidence.toFixed(3) ?? 'n/a'})`)
}
console.log(`\nResolution accuracy: ${resolveCorrect}/${fundTests.length} (${(resolveCorrect/fundTests.length*100).toFixed(0)}%)`)
if (failed.length) console.log(`Failed: ${failed.join(', ')}`)

console.log("\n=== BM25 SECTION AFFINITY AUDIT ===")
const docs = [
  "SBI Bluechip Fund is a large cap equity fund investing in top 100 companies by market capitalisation.",
  "Expense ratio is 1.05%. Exit load is 1% for redemption within 1 year of purchase.",
  "Fund manager is Sohini Andani. Benchmark is BSE 100 TRI. AUM is 42000 crore.",
  "Holdings: HDFC Bank 9.5%, Reliance Industries 8.2%, Infosys 7.1%, ICICI Bank 6.5%.",
  "Risk level is Very High. The fund invests primarily in equity and large cap stocks.",
]
const bm25 = new BM25(docs)

const bm25Tests = [
  { q: "expense ratio exit load", expectedTopDoc: 1 },
  { q: "fund manager benchmark AUM", expectedTopDoc: 2 },
  { q: "top holdings HDFC Bank", expectedTopDoc: 3 },
  { q: "risk level equity", expectedTopDoc: 4 },
]

let bm25Correct = 0
for (const { q, expectedTopDoc } of bm25Tests) {
  const scores = bm25.scoreAll(q)
  const topIdx = scores.reduce((best, s, i) => s > scores[best] ? i : best, 0)
  const ok = topIdx === expectedTopDoc
  if (ok) bm25Correct++
  console.log(`  ${ok ? "✓" : "✗"} "${q}" → top doc ${topIdx} (expected ${expectedTopDoc}) score=${scores[topIdx].toFixed(3)}`)
}
console.log(`\nBM25 accuracy: ${bm25Correct}/${bm25Tests.length} (${(bm25Correct/bm25Tests.length*100).toFixed(0)}%)`)

console.log("\n=== TOKENIZER AUDIT ===")
const tokTests = [
  "expense ratio exit load",
  "SBI Bluechip Fund 3 year returns CAGR",
  "risk volatile volatility charges",
]
for (const t of tokTests) {
  console.log(`  "${t}" → [${tokenize(t).join(', ')}]`)
}
