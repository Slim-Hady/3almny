export interface SampleTopicFolder {
  id: string;
  folderCode: string;
  title: string;
  subtopics: string[];
  visualEngine: string;
}

export interface SampleLecture {
  id: string;
  courseCode: string;
  title: string;
  subtitle: string;
  accentHex: string;
  totalSlides: number;
  skippedLogisticsSlides: number;
  examReadiness: number; // 0 - 100
  estimatedMinutes: number;
  visualStepsCount: number;
  flashcardsCount: number;
  keyTakeaway: string;
  readOnly: true;
  topicFolders: SampleTopicFolder[];
}

export const SAMPLE_LECTURES: readonly SampleLecture[] = [
  {
    id: "demo-cs201-pointers",
    courseCode: "CS201",
    title: "Memory & Pointers",
    subtitle: "Stack addresses, dereferencing, and why pointers stop silent bugs.",
    accentHex: "#E86F51",
    totalSlides: 46,
    skippedLogisticsSlides: 5,
    examReadiness: 84,
    estimatedMinutes: 14,
    visualStepsCount: 12,
    flashcardsCount: 8,
    keyTakeaway:
      "A pointer is just a regular box whose value happens to be another box's street address.",
    readOnly: true,
    topicFolders: [
      {
        id: "cs201-01",
        folderCode: "01",
        title: "Stack Memory & Addresses",
        subtopics: ["1.1 Byte slots & address strip", "1.2 int x = 42 in slot 102"],
        visualEngine: "Memory Grid 2.5D",
      },
      {
        id: "cs201-02",
        folderCode: "02",
        title: "Pointer Variables & Dereferencing",
        subtopics: ["2.1 Storing &x inside p", "2.2 Following *p back to 42"],
        visualEngine: "Pointer Arc Tracer",
      },
      {
        id: "cs201-03",
        folderCode: "03",
        title: "Dangling Pointers & Heap Leaks",
        subtopics: ["3.1 Freeing twice trap", "3.2 Null-guard checklist"],
        visualEngine: "Flip Flashcard Deck",
      },
    ],
  },
  {
    id: "demo-cs304-tcp",
    courseCode: "CS304",
    title: "TCP Handshake & Load Balancers",
    subtitle: "SYN / SYN-ACK / ACK packet hops and round-robin traffic splitting.",
    accentHex: "#B8E0A8",
    totalSlides: 62,
    skippedLogisticsSlides: 7,
    examReadiness: 72,
    estimatedMinutes: 18,
    visualStepsCount: 15,
    flashcardsCount: 10,
    keyTakeaway:
      "Both sides agree on starting sequence numbers before a single real payload byte leaves.",
    readOnly: true,
    topicFolders: [
      {
        id: "cs304-01",
        folderCode: "01",
        title: "Three-Way Handshake",
        subtopics: ["1.1 SYN + initial seq number", "1.2 SYN-ACK & ACK lock-in"],
        visualEngine: "Packet Hop Stage",
      },
      {
        id: "cs304-02",
        folderCode: "02",
        title: "L4 vs. L7 Load Balancing",
        subtopics: ["2.1 Round-robin vs least-conn", "2.2 Health checks & failover"],
        visualEngine: "System Topology 2.5D",
      },
      {
        id: "cs304-03",
        folderCode: "03",
        title: "Congestion Control Basics",
        subtopics: ["3.1 Slow start window doubling", "3.2 Packet loss halving"],
        visualEngine: "Flow Curve Canvas",
      },
    ],
  },
  {
    id: "demo-math210-gradient",
    courseCode: "MATH210",
    title: "Gradient Descent & Loss Landscapes",
    subtitle: "Step sizes, saddle points, and why huge learning rates bounce out.",
    accentHex: "#DDD6FE",
    totalSlides: 38,
    skippedLogisticsSlides: 4,
    examReadiness: 91,
    estimatedMinutes: 12,
    visualStepsCount: 11,
    flashcardsCount: 6,
    keyTakeaway:
      "Follow the negative slope downhill; the learning rate decides whether you land smoothly or overshoot.",
    readOnly: true,
    topicFolders: [
      {
        id: "math210-01",
        folderCode: "01",
        title: "Loss Surfaces & Partial Slopes",
        subtopics: ["1.1 Reading a contour valley", "1.2 Computing the gradient vector"],
        visualEngine: "Isometric Terrain",
      },
      {
        id: "math210-02",
        folderCode: "02",
        title: "Learning Rate Trade-Offs",
        subtopics: ["2.1 Too small: crawling forever", "2.2 Too big: zigzag divergence"],
        visualEngine: "Step-by-Step Plotter",
      },
      {
        id: "math210-03",
        folderCode: "03",
        title: "Momentum & Mini-Batches",
        subtopics: ["3.1 Escaping flat plateaus", "3.2 SGD noise as regularization"],
        visualEngine: "Flip Flashcard Deck",
      },
    ],
  },
] as const;
