export const SAMPLE_PAPER_TITLE =
  'Adaptive Retrieval-Augmented Summarization for Biomedical Literature';

export const SAMPLE_PAPER_CONTENT = `Abstract

Rapid growth in biomedical publishing makes it very hard for clinicians and researchers to synthesize newly published evidence. This study shows that an adaptive retrieval-augmented framework can significantly improve factual faithfulness when summarizing multi-document clinical trials. Across three public benchmarks, our method achieves a 14.2% reduction in unsupported claims compared to baseline models (Chen et al., 2024).

1. Introduction

Systematic literature reviews require substantial manual effort and often lag behind clinical practice by several years. Although recent large language models demonstrate strong fluency, they frequently produce subtle hallucinations when combining findings from conflicting studies [1]. Consequently, there is a pressing need for verification-aware summarization pipelines that preserve quantitative accuracy while maintaining readable academic prose.

2. Methodology

We used a two-stage indexing pipeline to segment 12,400 open-access articles into sentence-level evidence units. During inference, a lightweight reranker selects candidate passages based on semantic similarity and study design metadata. Then, the generator produces structured summaries constrained by inline citation pointers.

3. Results

Our experimental results indicate a significant gain in both citation precision and recall across all evaluated subsets. In particular, the proposed method outperformed zero-shot prompting on complex meta-analyses while lowering token latency by 28%. These findings suggest that combining lightweight reranking with citation-grounded decoding offers a practical path toward trustworthy scientific synthesis.`;
