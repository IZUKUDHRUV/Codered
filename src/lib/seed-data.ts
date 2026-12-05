import type {
  CriticalityTier,
  MaterialType,
  OverlapType,
  QuizQuestion,
  TopicStatus,
} from "./types";

export interface SeedMaterialInput {
  id: string;
  title: string;
  filename: string;
  materialType: MaterialType;
  formatExt: string;
  subsystem: string;
  eraYear: number;
  sourceAuthor: string;
  fileSizeBytes: number;
  extractedText: string;
  summary: string;
  keyConcepts: string[];
  estimatedMinutes: number;
  criticalityScore: number;
  criticalityTier: CriticalityTier;
  duplicateOfId: string | null;
  isCanonical: boolean;
  isArchived: boolean;
}

export interface SeedTopicInput {
  id: string;
  slug: string;
  title: string;
  subsystem: string;
  description: string;
  criticalityTier: CriticalityTier;
  criticalityScore: number;
  reinforcementPriority: number;
  estimatedMinutes: number;
  prerequisiteIds: string[];
  status: TopicStatus;
  orderIndex: number;
  keyTakeaways: string[];
  productionImpact: string;
  sampleExercise: string;
  quizQuestions: QuizQuestion[];
  materialLinks: Array<{
    materialId: string;
    relevanceScore: number;
    coverageRole: "primary" | "supplement" | "legacy_overlap";
  }>;
}

export interface SeedDuplicateInput {
  id: string;
  clusterTitle: string;
  primaryMaterialId: string;
  duplicateMaterialId: string;
  similarityScore: number;
  overlapType: OverlapType;
  sharedConcepts: string[];
  aiRecommendation: string;
  status:
    | "pending_review"
    | "merged_canonical"
    | "linked_supplement"
    | "marked_legacy"
    | "dismissed";
}

export const SEED_MATERIALS: SeedMaterialInput[] = [
  {
    id: "mat-arch-2024-pdf",
    title: "AegisCore v4 System Topology & Control Plane RFC",
    filename: "AegisCore_v4_Topology_RFC.pdf",
    materialType: "pdf",
    formatExt: "pdf",
    subsystem: "Ingestion Pipeline",
    eraYear: 2024,
    sourceAuthor: "Elena Vance (Principal Architect)",
    fileSizeBytes: 2480120,
    extractedText:
      "AegisCore processes 4.2M telemetry frames/sec across three tiers: Edge Collectors, the Ring-Buffer Ingestion Mesh, and the Raft-backed State Store. Every ingress collector maintains a bounded lock-free ring buffer (64MB per shard) and emits explicit HTTP 429 / gRPC RESOURCE_EXHAUSTED backpressure signals before tail latency spikes. Unbounded retries cause cascading OOM outages across downstream aggregators.",
    summary:
      "Authoritative v4 architecture blueprint detailing the 3-tier telemetry topology, bounded 64MB lock-free ring buffers, and mandatory backpressure contracts.",
    keyConcepts: ["ring buffer", "backpressure", "edge collectors", "telemetry frames", "oom prevention"],
    estimatedMinutes: 35,
    criticalityScore: 96,
    criticalityTier: "production_critical",
    duplicateOfId: null,
    isCanonical: true,
    isArchived: false,
  },
  {
    id: "mat-arch-2016-pptx",
    title: "AegisCore 2016 Architecture Onboarding Deck",
    filename: "Aegis_Architecture_2016_AllHands.pptx",
    materialType: "presentation",
    formatExt: "pptx",
    subsystem: "Ingestion Pipeline",
    eraYear: 2016,
    sourceAuthor: "M. Kowalski",
    fileSizeBytes: 5120400,
    extractedText:
      "Slide 1: AegisCore Three-Tier Telemetry Architecture. Edge Collectors forward frames into the Ring-Buffer Ingestion Mesh and Raft State Store. Slide 4: Bounded ring buffers prevent downstream OOM crashes. Note: Legacy 2016 ports (8091) were retired in v4.",
    summary:
      "2016 All-Hands slide deck covering the same three-tier telemetry architecture and ring-buffer concepts as the 2024 RFC, but referencing retired v2 ports.",
    keyConcepts: ["ring buffer", "three-tier architecture", "edge collectors", "raft state store"],
    estimatedMinutes: 25,
    criticalityScore: 54,
    criticalityTier: "legacy_reference",
    duplicateOfId: "mat-arch-2024-pdf",
    isCanonical: false,
    isArchived: false,
  },
  {
    id: "mat-ringbuf-2019-docx",
    title: "Ingestion Ring-Buffer Backpressure & Drop Policy Spec",
    filename: "Ingestion_Backpressure_Policy_v3.docx",
    materialType: "word",
    formatExt: "docx",
    subsystem: "Ingestion Pipeline",
    eraYear: 2019,
    sourceAuthor: "D. Patel (Staff SRE)",
    fileSizeBytes: 842100,
    extractedText:
      "When ring-buffer occupancy exceeds 80% high-watermark, Edge Collectors MUST trip circuit-breakers and emit gRPC RESOURCE_EXHAUSTED with a jittered Retry-After header. Never drop frames silently without incrementing telemetry_dropped_frames_total; silent drops masked the 2018 billing outage for 14 hours.",
    summary:
      "Operational specification defining the 80% high-watermark threshold, jittered Retry-After backpressure, and mandatory drop-counter metrics.",
    keyConcepts: ["high-watermark", "backpressure", "circuit-breaker", "retry-after", "drop counter"],
    estimatedMinutes: 25,
    criticalityScore: 95,
    criticalityTier: "production_critical",
    duplicateOfId: null,
    isCanonical: true,
    isArchived: false,
  },
  {
    id: "mat-ringbuf-copy-docx",
    title: "Copy of Ingestion Backpressure Policy (Shared Team Folder)",
    filename: "Copy_of_Ingestion_Backpressure_Policy_v3.docx",
    materialType: "word",
    formatExt: "docx",
    subsystem: "Ingestion Pipeline",
    eraYear: 2021,
    sourceAuthor: "Unknown (Team Share)",
    fileSizeBytes: 842100,
    extractedText:
      "When ring-buffer occupancy exceeds 80% high-watermark, Edge Collectors MUST trip circuit-breakers and emit gRPC RESOURCE_EXHAUSTED with a jittered Retry-After header. Never drop frames silently without incrementing telemetry_dropped_frames_total; silent drops masked the 2018 billing outage for 14 hours.",
    summary:
      "Exact copy of the 2019 Ingestion Ring-Buffer Backpressure Policy found in the legacy shared drive.",
    keyConcepts: ["high-watermark", "backpressure", "circuit-breaker", "retry-after"],
    estimatedMinutes: 25,
    criticalityScore: 40,
    criticalityTier: "legacy_reference",
    duplicateOfId: "mat-ringbuf-2019-docx",
    isCanonical: false,
    isArchived: true,
  },
  {
    id: "mat-raft-2023-pdf",
    title: "Consensus Quorum, WAL Durability & Split-Brain Recovery",
    filename: "AegisCore_Raft_WAL_Durability_2023.pdf",
    materialType: "pdf",
    formatExt: "pdf",
    subsystem: "Consensus & State Store",
    eraYear: 2023,
    sourceAuthor: "Dr. S. Lin",
    fileSizeBytes: 1920000,
    extractedText:
      "The AegisCore State Store uses a 5-node Raft quorum per region. Write-Ahead Log (WAL) segments must be fsynced to NVMe before acknowledging committed entries. During network partitions, never force-elect a minority node via --unsafe-force-leader unless all peer WAL offsets are verified; doing so causes irreversible split-brain state divergence.",
    summary:
      "Production-critical deep dive into 5-node Raft quorum invariants, NVMe WAL fsync guarantees, and safe recovery from network partitions.",
    keyConcepts: ["raft quorum", "write-ahead log", "fsync", "split-brain", "leader election"],
    estimatedMinutes: 40,
    criticalityScore: 98,
    criticalityTier: "production_critical",
    duplicateOfId: null,
    isCanonical: true,
    isArchived: false,
  },
  {
    id: "mat-raft-onenote-2022",
    title: "On-Call OneNote: Raft Split-Brain & Quorum Debugging Notes",
    filename: "SRE_OneNote_Raft_Quorum_Notes.html",
    materialType: "onenote",
    formatExt: "html",
    subsystem: "Consensus & State Store",
    eraYear: 2022,
    sourceAuthor: "Priya / On-Call Rotation",
    fileSizeBytes: 145000,
    extractedText:
      "Quick OneNote dump from Sev-1 #442: Check raft_term and wal_commit_index across all 5 nodes before touching quorum config. DO NOT run --unsafe-force-leader during partial rack brownouts. Snapshot compaction pauses if disk > 85%.",
    summary:
      "Field-tested OneNote troubleshooting cheatsheet summarizing Raft term inspection, WAL index checks, and disk compaction traps.",
    keyConcepts: ["raft_term", "wal_commit_index", "split-brain", "snapshot compaction", "sev-1"],
    estimatedMinutes: 15,
    criticalityScore: 91,
    criticalityTier: "production_critical",
    duplicateOfId: null,
    isCanonical: true,
    isArchived: false,
  },
  {
    id: "mat-sev1-video-2024",
    title: "Sev-1 Incident Postmortem: 2024 Cascading Retry Storm Walkthrough",
    filename: "Sev1_Retry_Storm_Postmortem_2024.mp4",
    materialType: "video",
    formatExt: "mp4",
    subsystem: "Deployment & Incident Runbooks",
    eraYear: 2024,
    sourceAuthor: "SRE Incident Command",
    fileSizeBytes: 148200000,
    extractedText:
      "Video walkthrough (28 min) dissecting the Feb 2024 production outage where disabled jittered backoff on edge collectors amplified a 3-second GC pause into a 40-minute cluster brownout. Covers live Grafana dashboards, circuit-breaker activation, and canary rollback.",
    summary:
      "Recorded engineering postmortem explaining how missing retry jitter caused a cluster-wide retry storm and how to execute emergency load-shedding.",
    keyConcepts: ["retry storm", "jittered backoff", "load shedding", "canary rollback", "sev-1"],
    estimatedMinutes: 28,
    criticalityScore: 94,
    criticalityTier: "production_critical",
    duplicateOfId: null,
    isCanonical: true,
    isArchived: false,
  },
  {
    id: "mat-sev1-transcript-2024",
    title: "Transcript: Sev-1 Cascading Retry Storm Postmortem",
    filename: "Sev1_Retry_Storm_Postmortem_2024.vtt",
    materialType: "transcript",
    formatExt: "vtt",
    subsystem: "Deployment & Incident Runbooks",
    eraYear: 2024,
    sourceAuthor: "Auto-Caption + SRE Review",
    fileSizeBytes: 64200,
    extractedText:
      "00:01:12 Elena: Notice at 14:02 UTC the collector retry queue jumped 18x because exponential backoff lacked random jitter. 00:08:45 We toggled the global load-shedding flag aegis.ingest.shed_pct=25 and rolled back build v4.12.3 within 4 minutes.",
    summary:
      "Timestamped VTT transcript of the 2024 Sev-1 postmortem video, enabling fast skimming and keyword search of emergency commands.",
    keyConcepts: ["retry storm", "jittered backoff", "load shedding", "canary rollback", "sev-1"],
    estimatedMinutes: 12,
    criticalityScore: 88,
    criticalityTier: "production_critical",
    duplicateOfId: null,
    isCanonical: false,
    isArchived: false,
  },
  {
    id: "mat-proto-2021-pdf",
    title: "Binary Telemetry Wire Protocol v3 (CRC32 & Protobuf Framing)",
    filename: "Telemetry_Wire_Protocol_v3.pdf",
    materialType: "pdf",
    formatExt: "pdf",
    subsystem: "Telemetry Protocol",
    eraYear: 2021,
    sourceAuthor: "A. Lindqvist",
    fileSizeBytes: 980400,
    extractedText:
      "Every AegisCore wire packet consists of a 16-byte network-endian header (magic 0xAE61, schema_version, payload_len, flags), a Protobuf v3 payload, and a trailing IEEE CRC32 checksum. Receivers reject frames with mismatched CRC32 before deserialization to prevent malformed memory allocations.",
    summary:
      "Foundational specification for the 16-byte binary header, network-endian framing, Protobuf schema evolution rules, and CRC32 validation.",
    keyConcepts: ["wire protocol", "crc32 checksum", "protobuf", "network-endian", "schema evolution"],
    estimatedMinutes: 30,
    criticalityScore: 80,
    criticalityTier: "foundational",
    duplicateOfId: null,
    isCanonical: true,
    isArchived: false,
  },
  {
    id: "mat-proto-sample-ts",
    title: "Sample Program: Wire Frame Encoder & CRC32 Validator (TypeScript)",
    filename: "wire_frame_codec.ts",
    materialType: "code",
    formatExt: "ts",
    subsystem: "Telemetry Protocol",
    eraYear: 2025,
    sourceAuthor: "Core SDK Team",
    fileSizeBytes: 6200,
    extractedText:
      "export function encodeTelemetryFrame(schemaVersion: number, payload: Uint8Array): Buffer { /* 16-byte header + protobuf payload + IEEE CRC32 footer */ } export function decodeAndVerifyFrame(buf: Buffer) { /* verifies magic 0xAE61 and CRC32 before parsing */ }",
    summary:
      "Runnable TypeScript reference implementation demonstrating safe binary frame encoding, endianness handling, and CRC32 verification.",
    keyConcepts: ["wire protocol", "crc32 checksum", "buffer encoding", "magic header"],
    estimatedMinutes: 20,
    criticalityScore: 84,
    criticalityTier: "foundational",
    duplicateOfId: null,
    isCanonical: true,
    isArchived: false,
  },
  {
    id: "mat-mtls-2023-docx",
    title: "Zero-Trust Service Identity, mTLS & Short-Lived Cert Rotation",
    filename: "ZeroTrust_mTLS_Rotation_Guide.docx",
    materialType: "word",
    formatExt: "docx",
    subsystem: "Auth & Zero-Trust",
    eraYear: 2023,
    sourceAuthor: "Security Architecture Group",
    fileSizeBytes: 710500,
    extractedText:
      "All east-west gRPC traffic inside AegisCore requires SPIFFE-backed mTLS with 4-hour leaf certificates rotated automatically by the local SDS sidecar. Hardcoding long-lived static PEM certs in environment variables breaks automated rotation and causes silent outage cliffs every 90 days.",
    summary:
      "Essential security guide covering SPIFFE mTLS identities, 4-hour SDS certificate rotation, and RBAC policy enforcement.",
    keyConcepts: ["mtls", "spiffe", "certificate rotation", "sds sidecar", "rbac"],
    estimatedMinutes: 25,
    criticalityScore: 90,
    criticalityTier: "production_critical",
    duplicateOfId: null,
    isCanonical: true,
    isArchived: false,
  },
  {
    id: "mat-mtls-onenote-2020",
    title: "OneNote: Old Static TLS Cert Renewal Checklist (2020)",
    filename: "OneNote_Manual_TLS_Renewal_2020.html",
    materialType: "onenote",
    formatExt: "html",
    subsystem: "Auth & Zero-Trust",
    eraYear: 2020,
    sourceAuthor: "Legacy Ops",
    fileSizeBytes: 48000,
    extractedText:
      "Manual checklist for generating static 90-day PEM certs via OpenSSL and restarting collector pods. Note: Mostly superseded by SDS sidecar rotation in 2023, though emergency break-glass certs still use this vault path.",
    summary:
      "2020 manual TLS renewal notes largely superseded by automated SPIFFE SDS rotation in 2023.",
    keyConcepts: ["tls", "certificate rotation", "pem", "vault"],
    estimatedMinutes: 15,
    criticalityScore: 46,
    criticalityTier: "legacy_reference",
    duplicateOfId: "mat-mtls-2023-docx",
    isCanonical: false,
    isArchived: false,
  },
  {
    id: "mat-canary-2024-pptx",
    title: "Safe Canary Rollouts, Feature Flags & 5-Minute Rollback Runbook",
    filename: "Canary_Deployments_Rollback_2024.pptx",
    materialType: "presentation",
    formatExt: "pptx",
    subsystem: "Deployment & Incident Runbooks",
    eraYear: 2024,
    sourceAuthor: "Release Engineering",
    fileSizeBytes: 3450000,
    extractedText:
      "Slide 2: Every PR ships behind an AegisFlag kill switch. Canary stage 1 receives 2% shadow + live traffic for 15 minutes. Automatic rollback triggers if p99 ingestion latency > 45ms or CRC error rate > 0.01%.",
    summary:
      "Step-by-step release engineering presentation explaining canary gates, automated SLO rollback thresholds, and kill-switch flags.",
    keyConcepts: ["canary rollout", "rollback", "kill switch", "p99 latency", "slo gate"],
    estimatedMinutes: 20,
    criticalityScore: 86,
    criticalityTier: "operational",
    duplicateOfId: null,
    isCanonical: true,
    isArchived: false,
  },
  {
    id: "mat-sample-backpressure-py",
    title: "Sample Program: Bounded Async Collector with Jittered Backoff (Python)",
    filename: "collector_backpressure_demo.py",
    materialType: "code",
    formatExt: "py",
    subsystem: "Ingestion Pipeline",
    eraYear: 2025,
    sourceAuthor: "Platform Enablement",
    fileSizeBytes: 4950,
    extractedText:
      "class BoundedRingCollector: def push(self, frame): if len(self.buf) >= self.high_watermark: raise BackpressureError(retry_after=jittered_backoff(attempt))",
    summary:
      "Clean Python reference collector showing bounded queue sizing, watermark shedding, and full-jitter exponential backoff.",
    keyConcepts: ["ring buffer", "backpressure", "jittered backoff", "bounded queue"],
    estimatedMinutes: 20,
    criticalityScore: 82,
    criticalityTier: "foundational",
    duplicateOfId: null,
    isCanonical: true,
    isArchived: false,
  },
  {
    id: "mat-legacy-1999-pdf",
    title: "1999 Mainframe EBCDIC Spool Bridge & Batch Tape Protocol",
    filename: "Mainframe_EBCDIC_Spool_Bridge_1999.pdf",
    materialType: "pdf",
    formatExt: "pdf",
    subsystem: "Legacy Mainframe Bridge",
    eraYear: 1999,
    sourceAuthor: "Systems Integration Group (1999)",
    fileSizeBytes: 3180000,
    extractedText:
      "Historical 1999 interface control document for the COBOL/EBCDIC nightly spool adapter. Only 2 financial settlement clients still route through the read-only legacy bridge; modern telemetry bypasses this subsystem entirely.",
    summary:
      "1999 historical reference covering the legacy COBOL/EBCDIC adapter kept only for two legacy audit batch jobs.",
    keyConcepts: ["ebcdic", "cobol", "mainframe bridge", "spool adapter"],
    estimatedMinutes: 45,
    criticalityScore: 28,
    criticalityTier: "legacy_reference",
    duplicateOfId: null,
    isCanonical: true,
    isArchived: false,
  },
  {
    id: "mat-legacy-2007-docx",
    title: "2007 SOAP/CORBA Migration Wrapper Notes (Deprecated)",
    filename: "SOAP_CORBA_Wrapper_2007.docx",
    materialType: "word",
    formatExt: "docx",
    subsystem: "Legacy Mainframe Bridge",
    eraYear: 2007,
    sourceAuthor: "Integration Team",
    fileSizeBytes: 512000,
    extractedText:
      "Wrapper notes describing the 2007 XML/SOAP facade over the 1999 EBCDIC spool bridge. Fully deprecated in 2018 except for archival log replay.",
    summary:
      "Deprecated 2007 SOAP wrapper documentation retained purely for historical context on legacy log replay.",
    keyConcepts: ["soap", "corba", "ebcdic", "deprecated"],
    estimatedMinutes: 25,
    criticalityScore: 22,
    criticalityTier: "legacy_reference",
    duplicateOfId: null,
    isCanonical: true,
    isArchived: false,
  },
];

export const SEED_TOPICS: SeedTopicInput[] = [
  {
    id: "top-system-map",
    slug: "aegiscore-3tier-topology",
    title: "AegisCore 3-Tier Topology & Data Flow",
    subsystem: "Ingestion Pipeline",
    description:
      "Build an accurate mental model of how 4.2M telemetry frames/sec travel from Edge Collectors through the Ring-Buffer Mesh into the Raft State Store.",
    criticalityTier: "foundational",
    criticalityScore: 92,
    reinforcementPriority: 9,
    estimatedMinutes: 30,
    prerequisiteIds: [],
    status: "approved",
    orderIndex: 1,
    keyTakeaways: [
      "Edge Collectors isolate untrusted network bursts from core storage shards.",
      "Every shard enforces a fixed 64MB lock-free ring buffer to cap memory usage.",
      "Ignore retired v2 ports (8091) in 2016 slide decks; v4 uses multiplexed gRPC on 9443.",
    ],
    productionImpact:
      "Prevents engineers from bypassing collector bounds or misrouting production traffic to deprecated ports.",
    sampleExercise:
      "Trace a telemetry frame from collector ingress to Raft commit index using the topology diagram and verify shard partition hashing.",
    quizQuestions: [
      {
        id: "q-topo-1",
        question: "What is the primary role of the bounded 64MB lock-free ring buffer at the ingestion tier?",
        options: [
          "Absorb short bursts while capping per-shard memory to prevent cascading OOM crashes",
          "Store 30 days of historical telemetry for ad-hoc SQL analytics",
          "Replace the Raft Write-Ahead Log on stateful storage nodes",
          "Convert Protobuf packets into EBCDIC mainframe records",
        ],
        correctIndex: 0,
        explanation:
          "Bounded ring buffers cap memory under spike loads and trigger explicit backpressure instead of letting queues grow until OOM.",
      },
      {
        id: "q-topo-2",
        question: "When reviewing the 2016 onboarding deck vs. the 2024 RFC, which detail is superseded?",
        options: [
          "Legacy port 8091 references—v4 routes over multiplexed mTLS gRPC on 9443",
          "The existence of Edge Collectors",
          "The need for telemetry framing",
          "The use of checksums on wire packets",
        ],
        correctIndex: 0,
        explanation:
          "The 2024 RFC supersedes the 2016 port mappings while preserving the core three-tier separation.",
      },
    ],
    materialLinks: [
      { materialId: "mat-arch-2024-pdf", relevanceScore: 0.98, coverageRole: "primary" },
      { materialId: "mat-arch-2016-pptx", relevanceScore: 0.62, coverageRole: "legacy_overlap" },
    ],
  },
  {
    id: "top-backpressure",
    slug: "ring-buffer-backpressure-invariants",
    title: "Ring-Buffer Backpressure & Load Shedding Invariants",
    subsystem: "Ingestion Pipeline",
    description:
      "Master the 80% high-watermark contract, gRPC RESOURCE_EXHAUSTED signaling, jittered backoff, and mandatory drop counters that prevent retry storms.",
    criticalityTier: "production_critical",
    criticalityScore: 98,
    reinforcementPriority: 10,
    estimatedMinutes: 35,
    prerequisiteIds: ["top-system-map"],
    status: "approved",
    orderIndex: 2,
    keyTakeaways: [
      "Trigger circuit-breakers and emit RESOURCE_EXHAUSTED at 80% buffer occupancy.",
      "Always pair exponential backoff with randomized full jitter to avoid synchronized retry storms.",
      "Never drop frames silently; every shed frame must increment telemetry_dropped_frames_total.",
    ],
    productionImpact:
      "Directly prevents Sev-1 retry storms like the Feb 2024 40-minute cluster brownout and silent billing data loss.",
    sampleExercise:
      "Inspect collector_backpressure_demo.py and trace what happens when 10,000 concurrent producers hit the 80% high-watermark without jitter.",
    quizQuestions: [
      {
        id: "q-bp-1",
        question: "At what ring-buffer occupancy threshold must Edge Collectors trip circuit-breakers and emit RESOURCE_EXHAUSTED?",
        options: ["80% high-watermark", "100% after OOM killer runs", "15% idle threshold", "50% only during midnight batch jobs"],
        correctIndex: 0,
        explanation:
          "The 80% high-watermark provides headroom to drain in-flight frames safely while signaling upstream callers to back off.",
      },
      {
        id: "q-bp-2",
        question: "Why did the Feb 2024 Sev-1 retry queue grow 18x after a brief 3-second GC pause?",
        options: [
          "Collectors retried synchronously without randomized jitter",
          "CRC32 checksums were enabled on wire packets",
          "The Raft cluster had 5 nodes instead of 3",
          "Developers used TypeScript instead of C++",
        ],
        correctIndex: 0,
        explanation:
          "Without randomized jitter, all collectors woke up at identical backoff intervals and hammered the recovering ingestion tier simultaneously.",
      },
    ],
    materialLinks: [
      { materialId: "mat-ringbuf-2019-docx", relevanceScore: 0.99, coverageRole: "primary" },
      { materialId: "mat-sample-backpressure-py", relevanceScore: 0.91, coverageRole: "supplement" },
      { materialId: "mat-sev1-transcript-2024", relevanceScore: 0.85, coverageRole: "supplement" },
    ],
  },
  {
    id: "top-raft-quorum",
    slug: "raft-quorum-wal-recovery",
    title: "Raft Quorum, WAL Durability & Split-Brain Safety",
    subsystem: "Consensus & State Store",
    description:
      "Learn how the 5-node Raft state store persists Write-Ahead Log segments to NVMe and what actions are strictly forbidden during network partitions.",
    criticalityTier: "production_critical",
    criticalityScore: 99,
    reinforcementPriority: 10,
    estimatedMinutes: 40,
    prerequisiteIds: ["top-system-map"],
    status: "approved",
    orderIndex: 3,
    keyTakeaways: [
      "5-node regional Raft quorum tolerates up to 2 node failures while preserving linearizable writes.",
      "WAL segments must fsync to NVMe before client acknowledgment.",
      "Never execute --unsafe-force-leader on a minority partition without verifying peer WAL offsets.",
    ],
    productionImpact:
      "Prevents irreversible split-brain state corruption during rack brownouts or storage maintenance.",
    sampleExercise:
      "Review the SRE OneNote checklist and walk through inspecting raft_term and wal_commit_index across 5 replicas.",
    quizQuestions: [
      {
        id: "q-raft-1",
        question: "How many simultaneous node failures can a 5-node AegisCore Raft quorum tolerate without losing write availability?",
        options: ["2 nodes", "4 nodes", "1 node maximum", "0 nodes"],
        correctIndex: 0,
        explanation: "A 5-node quorum requires a majority of 3 healthy nodes, tolerating up to 2 simultaneous failures.",
      },
      {
        id: "q-raft-2",
        question: "Why is running --unsafe-force-leader during a partial rack brownout dangerous?",
        options: [
          "It can elect a stale minority node and cause irreversible split-brain state divergence",
          "It automatically upgrades Protobuf schemas",
          "It clears local browser cookies",
          "It speeds up NVMe fsync throughput",
        ],
        correctIndex: 0,
        explanation: "Forcing leadership on a minority node bypasses Raft log-completeness invariants and diverges committed state.",
      },
    ],
    materialLinks: [
      { materialId: "mat-raft-2023-pdf", relevanceScore: 0.99, coverageRole: "primary" },
      { materialId: "mat-raft-onenote-2022", relevanceScore: 0.9, coverageRole: "supplement" },
    ],
  },
  {
    id: "top-wire-protocol",
    slug: "binary-wire-protocol-crc32",
    title: "Binary Telemetry Wire Protocol & CRC32 Validation",
    subsystem: "Telemetry Protocol",
    description:
      "Understand the 16-byte big-endian frame header, Protobuf v3 schema evolution rules, and mandatory pre-deserialization CRC32 verification.",
    criticalityTier: "foundational",
    criticalityScore: 84,
    reinforcementPriority: 8,
    estimatedMinutes: 30,
    prerequisiteIds: ["top-system-map"],
    status: "approved",
    orderIndex: 4,
    keyTakeaways: [
      "Frames begin with magic bytes 0xAE61 in network byte order (big-endian).",
      "Always validate the trailing IEEE CRC32 checksum before invoking Protobuf deserialization.",
      "Never reuse Protobuf field numbers when retiring telemetry fields.",
    ],
    productionImpact:
      "Prevents corrupted packets from triggering parser panics or silent telemetry corruption.",
    sampleExercise:
      "Run through wire_frame_codec.ts and verify how magic header 0xAE61 and CRC32 are computed and checked.",
    quizQuestions: [
      {
        id: "q-wire-1",
        question: "When must receivers verify the IEEE CRC32 checksum of an incoming telemetry frame?",
        options: [
          "Before Protobuf deserialization",
          "Only during weekly cold-storage compaction",
          "After writing the parsed object to Raft",
          "Only on HTTP/1.1 healthcheck endpoints",
        ],
        correctIndex: 0,
        explanation: "Pre-deserialization CRC32 checks reject bit-rotted or truncated frames before allocating Protobuf structures.",
      },
    ],
    materialLinks: [
      { materialId: "mat-proto-2021-pdf", relevanceScore: 0.97, coverageRole: "primary" },
      { materialId: "mat-proto-sample-ts", relevanceScore: 0.92, coverageRole: "supplement" },
    ],
  },
  {
    id: "top-mtls-identity",
    slug: "zero-trust-mtls-sds-rotation",
    title: "Zero-Trust Service Identity & Automated mTLS Rotation",
    subsystem: "Auth & Zero-Trust",
    description:
      "Learn how SPIFFE identities and 4-hour SDS sidecar certificate rotation secure east-west gRPC traffic without 90-day manual cert outages.",
    criticalityTier: "production_critical",
    criticalityScore: 91,
    reinforcementPriority: 9,
    estimatedMinutes: 25,
    prerequisiteIds: ["top-system-map"],
    status: "approved",
    orderIndex: 5,
    keyTakeaways: [
      "Services authenticate via SPIFFE IDs and 4-hour ephemeral certificates managed by SDS.",
      "Never embed static PEM certificates in environment variables or Docker images.",
      "Verify RBAC service-account scopes before deploying new gRPC consumers.",
    ],
    productionImpact:
      "Eliminates recurring 90-day certificate expiration outages and enforces least-privilege service access.",
    sampleExercise:
      "Audit a service deployment manifest to confirm SDS socket mounting replaces static PEM secrets.",
    quizQuestions: [
      {
        id: "q-mtls-1",
        question: "Why are static 90-day PEM certificates prohibited in modern AegisCore services?",
        options: [
          "They bypass 4-hour SDS rotation and create silent expiration outages every 90 days",
          "PEM files cannot represent RSA or ECDSA keys",
          "SDS sidecars only support HTTP without TLS",
          "Static certs increase Protobuf payload sizes",
        ],
        correctIndex: 0,
        explanation: "SDS automates 4-hour leaf rotation seamlessly; static PEM overrides reintroduce manual expiry cliffs.",
      },
    ],
    materialLinks: [
      { materialId: "mat-mtls-2023-docx", relevanceScore: 0.98, coverageRole: "primary" },
      { materialId: "mat-mtls-onenote-2020", relevanceScore: 0.52, coverageRole: "legacy_overlap" },
    ],
  },
  {
    id: "top-canary-rollback",
    slug: "canary-rollouts-incident-rollback",
    title: "Canary Gates, Kill Switches & 5-Minute Rollbacks",
    subsystem: "Deployment & Incident Runbooks",
    description:
      "Practice shipping safely behind AegisFlag kill switches, interpreting canary SLO gates, and executing rapid load-shedding during Sev-1 incidents.",
    criticalityTier: "operational",
    criticalityScore: 87,
    reinforcementPriority: 8,
    estimatedMinutes: 30,
    prerequisiteIds: ["top-backpressure"],
    status: "approved",
    orderIndex: 6,
    keyTakeaways: [
      "Gate every behavioral change behind an AegisFlag runtime kill switch.",
      "Canary rollbacks trigger automatically if p99 latency > 45ms or CRC errors > 0.01%.",
      "Use aegis.ingest.shed_pct to stabilize overloaded clusters before debugging root cause.",
    ],
    productionImpact:
      "Empowers novice engineers to ship their first production PR confidently with bounded blast radius.",
    sampleExercise:
      "Watch/read the Sev-1 Retry Storm Postmortem and trace the 4-minute mitigation timeline.",
    quizQuestions: [
      {
        id: "q-canary-1",
        question: "What is the first stabilizing action during an ingestion retry storm before deep root-cause debugging?",
        options: [
          "Engage graceful load shedding (aegis.ingest.shed_pct) and roll back the canary/recent build",
          "Restart all 5 Raft storage nodes simultaneously",
          "Delete WAL segments to free memory",
          "Disable CRC32 verification on collectors",
        ],
        correctIndex: 0,
        explanation: "Load shedding + rollback restores system headroom in minutes so operators can diagnose safely.",
      },
    ],
    materialLinks: [
      { materialId: "mat-canary-2024-pptx", relevanceScore: 0.96, coverageRole: "primary" },
      { materialId: "mat-sev1-video-2024", relevanceScore: 0.89, coverageRole: "supplement" },
      { materialId: "mat-sev1-transcript-2024", relevanceScore: 0.87, coverageRole: "supplement" },
    ],
  },
  {
    id: "top-legacy-bridge",
    slug: "legacy-mainframe-ebcdic-context",
    title: "Legacy Mainframe EBCDIC Bridge (Historical Context)",
    subsystem: "Legacy Mainframe Bridge",
    description:
      "Optional historical context on the 1999 COBOL/EBCDIC spool adapter and deprecated 2007 SOAP wrapper still running read-only for 2 legacy audit feeds.",
    criticalityTier: "legacy_reference",
    criticalityScore: 30,
    reinforcementPriority: 2,
    estimatedMinutes: 25,
    prerequisiteIds: ["top-system-map"],
    status: "approved",
    orderIndex: 7,
    keyTakeaways: [
      "Read-only bridge maintained strictly for two legacy financial settlement replay feeds.",
      "Do not route new telemetry services through the 1999 spool or 2007 SOAP facade.",
    ],
    productionImpact:
      "Prevents novice engineers from wasting weeks studying deprecated 1999–2007 subsystems during onboarding.",
    sampleExercise:
      "Identify which two audit endpoints still touch the read-only spool adapter in config/legacy_routes.yaml.",
    quizQuestions: [
      {
        id: "q-leg-1",
        question: "How should new telemetry pipelines interact with the 1999 EBCDIC spool bridge?",
        options: [
          "They should bypass it completely—it is read-only for 2 legacy audit feeds",
          "All new gRPC collectors must serialize to EBCDIC first",
          "It replaces the Raft State Store in production",
          "It handles SPIFFE mTLS rotation",
        ],
        correctIndex: 0,
        explanation: "The EBCDIC bridge is isolated legacy infrastructure and should not be used for new development.",
      },
    ],
    materialLinks: [
      { materialId: "mat-legacy-1999-pdf", relevanceScore: 0.95, coverageRole: "primary" },
      { materialId: "mat-legacy-2007-docx", relevanceScore: 0.82, coverageRole: "legacy_overlap" },
    ],
  },
];

export const SEED_DUPLICATES: SeedDuplicateInput[] = [
  {
    id: "dup-cluster-1",
    clusterTitle: "Ingestion Pipeline: 2019 Policy ↔ Shared Drive Copy",
    primaryMaterialId: "mat-ringbuf-2019-docx",
    duplicateMaterialId: "mat-ringbuf-copy-docx",
    similarityScore: 1.0,
    overlapType: "exact_duplicate",
    sharedConcepts: ["high-watermark", "backpressure", "circuit-breaker", "retry-after"],
    aiRecommendation:
      "Exact 100% text match detected across shared team folders. Already archived duplicate copy to save 25 minutes of redundant reading.",
    status: "merged_canonical",
  },
  {
    id: "dup-cluster-2",
    clusterTitle: "Ingestion Topology: 2024 RFC ↔ 2016 All-Hands Deck",
    primaryMaterialId: "mat-arch-2024-pdf",
    duplicateMaterialId: "mat-arch-2016-pptx",
    similarityScore: 0.74,
    overlapType: "superseded_version",
    sharedConcepts: ["ring buffer", "edge collectors", "three-tier architecture"],
    aiRecommendation:
      "The 2024 Topology RFC supersedes the 2016 PowerPoint deck (which references retired v2 ports). Recommend marking 2016 deck as Legacy Reference.",
    status: "pending_review",
  },
  {
    id: "dup-cluster-3",
    clusterTitle: "Sev-1 Postmortem: MP4 Video ↔ VTT Transcript",
    primaryMaterialId: "mat-sev1-video-2024",
    duplicateMaterialId: "mat-sev1-transcript-2024",
    similarityScore: 0.89,
    overlapType: "cross_format_overlap",
    sharedConcepts: ["retry storm", "jittered backoff", "load shedding", "canary rollback"],
    aiRecommendation:
      "Complementary media pair (MP4 Video + VTT Transcript). Recommend linking as supplement so time-constrained engineers can skim the 12-min transcript or watch the 28-min video.",
    status: "linked_supplement",
  },
  {
    id: "dup-cluster-4",
    clusterTitle: "Auth & Zero-Trust: 2023 SDS Guide ↔ 2020 Manual TLS OneNote",
    primaryMaterialId: "mat-mtls-2023-docx",
    duplicateMaterialId: "mat-mtls-onenote-2020",
    similarityScore: 0.66,
    overlapType: "superseded_version",
    sharedConcepts: ["certificate rotation", "tls", "vault"],
    aiRecommendation:
      "2023 SPIFFE/SDS automated rotation guide supersedes the 2020 manual PEM renewal checklist. Review and mark 2020 OneNote page as Legacy Reference.",
    status: "pending_review",
  },
  {
    id: "dup-cluster-5",
    clusterTitle: "Telemetry Protocol: Wire Spec PDF ↔ TypeScript Codec Sample",
    primaryMaterialId: "mat-proto-2021-pdf",
    duplicateMaterialId: "mat-proto-sample-ts",
    similarityScore: 0.68,
    overlapType: "cross_format_overlap",
    sharedConcepts: ["wire protocol", "crc32 checksum", "magic header"],
    aiRecommendation:
      "High conceptual overlap between specification PDF and runnable TypeScript sample program. Keep both linked for hands-on learning.",
    status: "pending_review",
  },
];
