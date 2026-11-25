import { SAMPLE_LECTURES } from "@/lib/demo/sample-lectures";
import type { LectureDetailResponse, SlideDetail } from "@/lib/lectures/types";
import {
  createEmptyVisualLessonProgress,
  makeVisualStepKey,
  MAX_CHECKPOINT_ATTEMPTS_BEFORE_REVEAL,
  VISUAL_LESSON_PROMPT_VERSION,
  VISUAL_LESSON_SCHEMA_VERSION,
  type SubmitCheckpointRequest,
  type SubmitCheckpointResponse,
  type VisualLessonBlueprint,
  type VisualLessonProgressState,
  type VisualLessonReadyResponse,
} from "@/lib/visual-lesson/types";

const DEMO_CS201_BLUEPRINT: VisualLessonBlueprint = {
  pdfId: "demo-cs201-pointers",
  schemaVersion: VISUAL_LESSON_SCHEMA_VERSION,
  title: "CS201 · Memory & Pointers",
  isFlatSingleModule: false,
  hasStudyContent: true,
  skippedLogisticsCount: 5,
  folders: [
    {
      folderId: "cs201_f1",
      folderTitle: "01 · Stack Memory & Pointers",
      modules: [
        {
          moduleId: "cs201_mod_memory",
          title: "How Pointers Follow Addresses",
          summary:
            "Watch variables drop into numbered stack cells and see how a pointer stores another cell's street address.",
          slideNumbers: [6, 7, 8, 9],
          visualType: "isometric_memory",
          flashcards: [],
          steps: [
            {
              stepIndex: 0,
              badge: "PROBLEM",
              heading: "Memory is just numbered boxes",
              explanation:
                "RAM is a tidy strip of numbered byte slots. Before your code runs, each slot has a fixed street address like `101`, `102`, `103`, `104`, and `105`.",
              callout: {
                type: "KEY IDEA",
                text: "Every variable lives at a real numeric address in memory.",
              },
              codeLines: [
                "// Stack frame starts empty",
                "int x = 42;",
                "int* p = &x;",
                "int y = *p;",
              ],
              activeCodeLine: 0,
              metrics: [
                { label: "Free Slots", value: "5", tone: "butter" },
                { label: "Address Range", value: "101–105", tone: "dark" },
              ],
              sceneState: {
                nodes: [
                  {
                    id: "slot_101",
                    label: "empty",
                    sublabel: "addr 101",
                    value: "—",
                    gridX: 0,
                    gridY: 1,
                    style: "cream",
                    emphasis: "dimmed",
                  },
                  {
                    id: "slot_102",
                    label: "empty",
                    sublabel: "addr 102",
                    value: "—",
                    gridX: 1,
                    gridY: 1,
                    style: "cream",
                    emphasis: "normal",
                  },
                  {
                    id: "slot_103",
                    label: "empty",
                    sublabel: "addr 103",
                    value: "—",
                    gridX: 2,
                    gridY: 1,
                    style: "cream",
                    emphasis: "dimmed",
                  },
                  {
                    id: "slot_104",
                    label: "empty",
                    sublabel: "addr 104",
                    value: "—",
                    gridX: 3,
                    gridY: 1,
                    style: "cream",
                    emphasis: "dimmed",
                  },
                  {
                    id: "slot_105",
                    label: "empty",
                    sublabel: "addr 105",
                    value: "—",
                    gridX: 4,
                    gridY: 1,
                    style: "cream",
                    emphasis: "dimmed",
                  },
                ],
                arrows: [],
                packets: [],
                callouts: [
                  {
                    targetNodeId: "slot_102",
                    text: "Each slot has a fixed address",
                    tone: "dark",
                  },
                ],
              },
              checkpoint: null,
            },
            {
              stepIndex: 1,
              badge: "STEP",
              heading: "Drop int x = 42 into slot 102",
              explanation:
                "Declaring `int x = 42` reserves box `102` and drops the value **42** inside it. The name `x` is just a friendly nickname the compiler maps to address `102`.",
              callout: {
                type: "TIP",
                text: "`&x` asks: 'Which street address does x live at?' Answer: 102.",
              },
              codeLines: [
                "// Stack frame starts empty",
                "int x = 42;",
                "int* p = &x;",
                "int y = *p;",
              ],
              activeCodeLine: 1,
              metrics: [
                { label: "x value", value: "42", tone: "coral" },
                { label: "&x address", value: "102", tone: "dark" },
              ],
              sceneState: {
                nodes: [
                  {
                    id: "slot_101",
                    label: "empty",
                    sublabel: "addr 101",
                    value: "—",
                    gridX: 0,
                    gridY: 1,
                    style: "cream",
                    emphasis: "dimmed",
                  },
                  {
                    id: "slot_102",
                    label: "x",
                    sublabel: "addr 102",
                    value: "42",
                    gridX: 1,
                    gridY: 1,
                    style: "coral_hatch",
                    emphasis: "active",
                  },
                  {
                    id: "slot_103",
                    label: "empty",
                    sublabel: "addr 103",
                    value: "—",
                    gridX: 2,
                    gridY: 1,
                    style: "cream",
                    emphasis: "dimmed",
                  },
                  {
                    id: "slot_104",
                    label: "empty",
                    sublabel: "addr 104",
                    value: "—",
                    gridX: 3,
                    gridY: 1,
                    style: "cream",
                    emphasis: "dimmed",
                  },
                  {
                    id: "slot_105",
                    label: "empty",
                    sublabel: "addr 105",
                    value: "—",
                    gridX: 4,
                    gridY: 1,
                    style: "cream",
                    emphasis: "dimmed",
                  },
                ],
                arrows: [],
                packets: [],
                callouts: [
                  {
                    targetNodeId: "slot_102",
                    text: "x lives at 102 -> value 42",
                    tone: "coral",
                  },
                ],
              },
              checkpoint: null,
            },
            {
              stepIndex: 2,
              badge: "READ",
              heading: "Store &x inside pointer p",
              explanation:
                "Now `int* p = &x` allocates slot `105` and stores **102** (the address of `x`) inside `p`. A pointer does not copy `42` — it only saves the map coordinate!",
              callout: {
                type: "TRAP",
                text: "Don't mix up `p` (102) with `*p` (the 42 living at 102).",
              },
              codeLines: [
                "// Stack frame starts empty",
                "int x = 42;",
                "int* p = &x;",
                "int y = *p;",
              ],
              activeCodeLine: 2,
              metrics: [
                { label: "p holds", value: "102", tone: "butter" },
                { label: "p address", value: "105", tone: "dark" },
              ],
              sceneState: {
                nodes: [
                  {
                    id: "slot_101",
                    label: "empty",
                    sublabel: "addr 101",
                    value: "—",
                    gridX: 0,
                    gridY: 1,
                    style: "cream",
                    emphasis: "dimmed",
                  },
                  {
                    id: "slot_102",
                    label: "x",
                    sublabel: "addr 102",
                    value: "42",
                    gridX: 1,
                    gridY: 1,
                    style: "mint",
                    emphasis: "normal",
                  },
                  {
                    id: "slot_103",
                    label: "empty",
                    sublabel: "addr 103",
                    value: "—",
                    gridX: 2,
                    gridY: 1,
                    style: "cream",
                    emphasis: "dimmed",
                  },
                  {
                    id: "slot_104",
                    label: "empty",
                    sublabel: "addr 104",
                    value: "—",
                    gridX: 3,
                    gridY: 1,
                    style: "cream",
                    emphasis: "dimmed",
                  },
                  {
                    id: "slot_105",
                    label: "p (int*)",
                    sublabel: "addr 105",
                    value: "102",
                    gridX: 4,
                    gridY: 1,
                    style: "butter",
                    emphasis: "active",
                  },
                ],
                arrows: [],
                packets: [],
                callouts: [
                  {
                    targetNodeId: "slot_105",
                    text: "p stores address 102",
                    tone: "butter",
                  },
                ],
              },
              checkpoint: {
                checkpointId: "cp_cs201_click_p",
                kind: "click_node",
                prompt:
                  "Click the memory block that stores the address `102` (not the value `42`).",
                targetNodeId: "slot_105",
                hint: "Look for the pointer variable `p` — its value is the street address of `x`.",
                explanationOnReveal:
                  "Slot 105 (`p`) stores `102`, which is the address of `x`. Slot 102 holds the actual integer `42`.",
                slideNumber: 8,
              },
            },
            {
              stepIndex: 3,
              badge: "KEY IDEA",
              heading: "Dereference *p to follow the arc",
              explanation:
                "Writing `*p` tells the CPU: read the address stored in `p` (`102`), hop across memory to box `102`, and pull out **42**.",
              callout: {
                type: "KEY IDEA",
                text: "Changing `*p = 99` updates `x` in place because both reach box 102.",
              },
              codeLines: [
                "// Stack frame starts empty",
                "int x = 42;",
                "int* p = &x;",
                "int y = *p; // reads 42 via 102",
              ],
              activeCodeLine: 3,
              metrics: [
                { label: "*p reads", value: "42", tone: "mint" },
                { label: "Hops", value: "1 dereference", tone: "coral" },
              ],
              sceneState: {
                nodes: [
                  {
                    id: "slot_101",
                    label: "empty",
                    sublabel: "addr 101",
                    value: "—",
                    gridX: 0,
                    gridY: 1,
                    style: "cream",
                    emphasis: "dimmed",
                  },
                  {
                    id: "slot_102",
                    label: "x",
                    sublabel: "addr 102",
                    value: "42",
                    gridX: 1,
                    gridY: 1,
                    style: "coral_hatch",
                    emphasis: "active",
                  },
                  {
                    id: "slot_103",
                    label: "empty",
                    sublabel: "addr 103",
                    value: "—",
                    gridX: 2,
                    gridY: 1,
                    style: "cream",
                    emphasis: "dimmed",
                  },
                  {
                    id: "slot_104",
                    label: "empty",
                    sublabel: "addr 104",
                    value: "—",
                    gridX: 3,
                    gridY: 1,
                    style: "cream",
                    emphasis: "dimmed",
                  },
                  {
                    id: "slot_105",
                    label: "p (int*)",
                    sublabel: "addr 105",
                    value: "102",
                    gridX: 4,
                    gridY: 1,
                    style: "butter",
                    emphasis: "normal",
                  },
                ],
                arrows: [
                  {
                    id: "arr_deref",
                    from: "slot_105",
                    to: "slot_102",
                    label: "follow *p",
                    animateDraw: true,
                    curved: true,
                    style: "coral",
                  },
                ],
                packets: [
                  {
                    id: "pkt_deref",
                    arrowId: "arr_deref",
                    label: "*p -> 42",
                    color: "coral",
                  },
                ],
                callouts: [
                  {
                    targetNodeId: "slot_102",
                    text: "value at p -> 42",
                    tone: "mint",
                  },
                ],
              },
              checkpoint: null,
            },
          ],
        },
        {
          moduleId: "cs201_mod_compare",
          title: "Stack vs. Heap Allocation",
          summary:
            "Compare automatic LIFO stack frames against manually managed heap memory blocks side by side.",
          slideNumbers: [14, 15, 16],
          visualType: "isometric_compare",
          flashcards: [],
          steps: [
            {
              stepIndex: 0,
              badge: "COMPARE",
              heading: "Fast automatic Stack vs flexible Heap",
              explanation:
                "The **Stack** pushes and pops local variables automatically in strict LIFO order. The **Heap** gives you dynamic blocks that survive after a function returns, but you must free them yourself.",
              callout: {
                type: "COST",
                text: "Stack allocation is O(1) pointer bump; Heap requires searching a free list.",
              },
              codeLines: [
                "int a = 10;           // Stack",
                "int* h = malloc(4);   // Heap",
                "*h = 10;",
                "free(h);              // Required!",
              ],
              activeCodeLine: 1,
              metrics: [
                { label: "Stack Speed", value: "Instant (LIFO)", tone: "mint" },
                { label: "Heap Lifetime", value: "Until free()", tone: "butter" },
              ],
              sceneState: {
                compareLabels: {
                  left: "Stack (Auto LIFO)",
                  right: "Heap (Dynamic)",
                },
                nodes: [
                  {
                    id: "stk_main",
                    label: "main() frame",
                    value: "a = 10",
                    gridX: 0,
                    gridY: 1,
                    group: "left",
                    style: "mint",
                    emphasis: "normal",
                  },
                  {
                    id: "stk_fn",
                    label: "helper() frame",
                    value: "tmp = 5",
                    gridX: 1,
                    gridY: 1,
                    gridZ: 1,
                    group: "left",
                    style: "coral_hatch",
                    emphasis: "active",
                  },
                  {
                    id: "heap_ptr",
                    label: "ptr h",
                    value: "0x8F0",
                    gridX: 3,
                    gridY: 1,
                    group: "right",
                    style: "butter",
                    emphasis: "normal",
                  },
                  {
                    id: "heap_blk",
                    label: "malloc(4)",
                    value: "10",
                    gridX: 4,
                    gridY: 0,
                    group: "right",
                    style: "lavender",
                    emphasis: "active",
                  },
                ],
                arrows: [
                  {
                    id: "arr_heap_link",
                    from: "heap_ptr",
                    to: "heap_blk",
                    label: "owns",
                    curved: true,
                    style: "coral",
                  },
                ],
                packets: [
                  {
                    id: "pkt_heap_alloc",
                    arrowId: "arr_heap_link",
                    label: "0x8F0",
                    color: "butter",
                  },
                ],
                callouts: [
                  {
                    targetNodeId: "stk_fn",
                    text: "Auto-popped on return",
                    tone: "mint",
                  },
                ],
              },
              checkpoint: null,
            },
            {
              stepIndex: 1,
              badge: "COST",
              heading: "What happens when the function returns?",
              explanation:
                "When `helper()` finishes, its stack frame vanishes instantly. On the right, if you forget `free(h)` before losing `h`, the heap block becomes an unreachable **memory leak**!",
              callout: {
                type: "TRAP",
                text: "Always pair every `malloc` with one `free` and set `h = NULL` after freeing.",
              },
              codeLines: [
                "void helper() {",
                "  int* h = malloc(4);",
                "  // forgot free(h)!",
                "} // h disappears -> LEAK",
              ],
              activeCodeLine: 3,
              metrics: [
                { label: "Stack", value: "Cleanly popped", tone: "mint" },
                { label: "Heap", value: "Leaked block!", tone: "coral" },
              ],
              sceneState: {
                compareLabels: {
                  left: "Stack (Auto Cleanup)",
                  right: "Heap (Leak Risk)",
                },
                nodes: [
                  {
                    id: "stk_main",
                    label: "main() frame",
                    value: "a = 10",
                    gridX: 0,
                    gridY: 1,
                    group: "left",
                    style: "mint",
                    emphasis: "active",
                  },
                  {
                    id: "heap_blk",
                    label: "Orphan Block",
                    value: "LEAK",
                    gridX: 4,
                    gridY: 0,
                    group: "right",
                    style: "rose",
                    emphasis: "active",
                  },
                ],
                arrows: [],
                packets: [],
                callouts: [
                  {
                    targetNodeId: "heap_blk",
                    text: "No pointer left -> leaked!",
                    tone: "coral",
                  },
                ],
              },
              checkpoint: {
                checkpointId: "cp_cs201_mc_leak",
                kind: "multiple_choice",
                prompt:
                  "Why does a memory leak happen on the Heap when a function returns without calling `free(h)`?",
                options: [
                  "The local pointer `h` disappears from the Stack, leaving the Heap block allocated with no way to reach or free it.",
                  "The Stack automatically deletes all Heap blocks every 10 milliseconds.",
                  "The CPU turns the Heap into read-only memory.",
                  "Pointers can only store values smaller than 255.",
                ],
                correctOptionIndex: 0,
                hint: "Think about where the pointer variable `h` itself lives vs. where the `malloc` block lives.",
                explanationOnReveal:
                  "The pointer `h` lives on the Stack and disappears when the function returns, while the `malloc` block stays allocated on the Heap — stranding it with no reference.",
                slideNumber: 16,
              },
            },
          ],
        },
      ],
    },
    {
      folderId: "cs201_f2",
      folderTitle: "02 · Safety & Exam Recall",
      modules: [
        {
          moduleId: "cs201_mod_cards",
          title: "Pointer Safety Flashcards",
          summary:
            "Lock in the four highest-yield pointer rules professors love putting on midterms.",
          slideNumbers: [21, 22, 24],
          visualType: "flashcard_deck",
          steps: [],
          flashcards: [
            {
              cardId: "fc_cs201_1",
              frontQuestion: "What is the exact difference between `&x` and `*p`?",
              backAnswer:
                "`&x` is the **address-of** operator — it returns the memory address where `x` lives. `*p` is the **dereference** operator — it follows the address stored in `p` to read or modify the value there.",
              examTip: "Read `&` aloud as 'address of' and `*` as 'value at'.",
              slideNumber: 21,
            },
            {
              cardId: "fc_cs201_2",
              frontQuestion: "What is a **dangling pointer** and how do you stop it?",
              backAnswer:
                "A dangling pointer still holds a memory address after that block has already been freed (or its stack frame returned). Set `p = NULL;` right after `free(p);` so you never accidentally dereference stale memory.",
              examTip: "Freeing the same non-NULL pointer twice triggers undefined behavior (double free).",
              slideNumber: 22,
            },
            {
              cardId: "fc_cs201_3",
              frontQuestion: "Why does `sizeof(p)` stay 8 bytes on a 64-bit machine even if `p` points to a 10,000-int array?",
              backAnswer:
                "Because `p` only stores a single **64-bit memory address**, not the elements inside the array.",
              examTip: "Always pass the array length as a separate parameter alongside the pointer.",
              slideNumber: 24,
            },
            {
              cardId: "fc_cs201_4",
              frontQuestion: "In pointer arithmetic, if `int* p = 1000` (4-byte ints), what address is `p + 1`?",
              backAnswer:
                "`1004` — adding 1 to a typed pointer advances by `1 × sizeof(int)` bytes, not 1 single byte.",
              examTip: "For `double*` (8 bytes), `p + 2` jumps by $2 \\times 8 = 16$ bytes.",
              slideNumber: 24,
            },
          ],
        },
      ],
    },
  ],
};

const DEMO_CS304_BLUEPRINT: VisualLessonBlueprint = {
  pdfId: "demo-cs304-tcp",
  schemaVersion: VISUAL_LESSON_SCHEMA_VERSION,
  title: "CS304 · TCP Handshake & Load Balancers",
  isFlatSingleModule: false,
  hasStudyContent: true,
  skippedLogisticsCount: 7,
  folders: [
    {
      folderId: "cs304_f1",
      folderTitle: "01 · Three-Way Handshake",
      modules: [
        {
          moduleId: "cs304_mod_flow",
          title: "SYN -> SYN-ACK -> ACK",
          summary:
            "Follow live TCP packets hopping between Client and Server before the first byte of application data leaves.",
          slideNumbers: [4, 5, 6, 7],
          visualType: "isometric_flow",
          flashcards: [],
          steps: [
            {
              stepIndex: 0,
              badge: "STEP",
              heading: "Step 1: Client sends SYN",
              explanation:
                "The Client starts in `SYN_SENT` and sends a **SYN** packet carrying its random starting sequence number (`seq = 100`).",
              callout: {
                type: "KEY IDEA",
                text: "Random initial sequence numbers help prevent old stray packets from corrupting new connections.",
              },
              codeLines: [
                "Client: state = SYN_SENT",
                "Client -> Server: SYN (seq=100)",
                "Server: state = SYN_RCVD",
                "Client: state = ESTABLISHED",
              ],
              activeCodeLine: 1,
              metrics: [
                { label: "Packet", value: "SYN", tone: "coral" },
                { label: "Client Seq", value: "100", tone: "dark" },
              ],
              sceneState: {
                nodes: [
                  {
                    id: "client",
                    label: "Client",
                    sublabel: "SYN_SENT",
                    value: "seq=100",
                    gridX: 0,
                    gridY: 1,
                    style: "coral_hatch",
                    emphasis: "active",
                  },
                  {
                    id: "net",
                    label: "Network",
                    sublabel: "IP Transit",
                    value: "RTT 18ms",
                    gridX: 2,
                    gridY: 1,
                    style: "cream",
                    emphasis: "normal",
                  },
                  {
                    id: "server",
                    label: "Server",
                    sublabel: "LISTEN",
                    value: ":443",
                    gridX: 4,
                    gridY: 1,
                    style: "lavender",
                    emphasis: "normal",
                  },
                ],
                arrows: [
                  {
                    id: "arr_syn_1",
                    from: "client",
                    to: "net",
                    style: "coral",
                    animateDraw: true,
                  },
                  {
                    id: "arr_syn_2",
                    from: "net",
                    to: "server",
                    label: "SYN",
                    style: "coral",
                    animateDraw: true,
                  },
                ],
                packets: [
                  {
                    id: "pkt_syn_1",
                    arrowId: "arr_syn_1",
                    label: "SYN 100",
                    color: "coral",
                  },
                  {
                    id: "pkt_syn_2",
                    arrowId: "arr_syn_2",
                    label: "SYN 100",
                    color: "coral",
                  },
                ],
                callouts: [
                  {
                    targetNodeId: "client",
                    text: "Picks random seq = 100",
                    tone: "coral",
                  },
                ],
              },
              checkpoint: null,
            },
            {
              stepIndex: 1,
              badge: "READ",
              heading: "Step 2: Server replies SYN-ACK",
              explanation:
                "The Server confirms the Client's sequence number with `ack = 101` (`100 + 1`) AND announces its own starting sequence number (`seq = 500`).",
              callout: {
                type: "TIP",
                text: "ACK always means 'the NEXT byte number I expect from you'.",
              },
              codeLines: [
                "Client -> Server: SYN (seq=100)",
                "Server -> Client: SYN-ACK (seq=500, ack=101)",
                "Client -> Server: ACK (ack=501)",
                "// Both sides ESTABLISHED",
              ],
              activeCodeLine: 1,
              metrics: [
                { label: "Server Seq", value: "500", tone: "lavender" },
                { label: "Ack Sent", value: "101", tone: "mint" },
              ],
              sceneState: {
                nodes: [
                  {
                    id: "client",
                    label: "Client",
                    sublabel: "WAITING",
                    value: "seq=100",
                    gridX: 0,
                    gridY: 1,
                    style: "butter",
                    emphasis: "normal",
                  },
                  {
                    id: "net",
                    label: "Network",
                    sublabel: "IP Transit",
                    value: "1 RTT",
                    gridX: 2,
                    gridY: 1,
                    style: "cream",
                    emphasis: "normal",
                  },
                  {
                    id: "server",
                    label: "Server",
                    sublabel: "SYN_RCVD",
                    value: "seq=500",
                    gridX: 4,
                    gridY: 1,
                    style: "coral_hatch",
                    emphasis: "active",
                  },
                ],
                arrows: [
                  {
                    id: "arr_synack_1",
                    from: "server",
                    to: "net",
                    style: "mint",
                    curved: true,
                    animateDraw: true,
                  },
                  {
                    id: "arr_synack_2",
                    from: "net",
                    to: "client",
                    label: "SYN-ACK",
                    style: "mint",
                    curved: true,
                    animateDraw: true,
                  },
                ],
                packets: [
                  {
                    id: "pkt_sa_1",
                    arrowId: "arr_synack_1",
                    label: "ack=101",
                    color: "mint",
                  },
                  {
                    id: "pkt_sa_2",
                    arrowId: "arr_synack_2",
                    label: "seq=500",
                    color: "mint",
                  },
                ],
                callouts: [
                  {
                    targetNodeId: "server",
                    text: "Confirms 100+1, sends 500",
                    tone: "mint",
                  },
                ],
              },
              checkpoint: {
                checkpointId: "cp_cs304_ack_num",
                kind: "multiple_choice",
                prompt:
                  "The Server just sent `SYN-ACK` with `seq = 500`. What `ack` number must the Client put in Step 3?",
                options: [
                  "ack = 501 (confirming receipt of Server's SYN)",
                  "ack = 500 (echoing the exact same number)",
                  "ack = 100 (resetting back to Client's start)",
                  "ack = 0 (data hasn't started yet)",
                ],
                correctOptionIndex: 0,
                hint: "Remember: a SYN flag consumes 1 sequence number, so ACK is always `seq + 1`.",
                explanationOnReveal:
                  "The Client responds with `ack = 501` (`500 + 1`) to tell the Server it received the SYN and is ready for byte 501.",
                slideNumber: 6,
              },
            },
            {
              stepIndex: 2,
              badge: "KEY IDEA",
              heading: "Step 3: ACK locks in ESTABLISHED",
              explanation:
                "The Client replies with `ACK (ack = 501)`. Both sides now enter **ESTABLISHED** and can stream full-duplex HTTP/TLS payloads reliably!",
              callout: {
                type: "COST",
                text: "TCP setup costs 1 full Round-Trip Time (RTT) before real data arrives.",
              },
              codeLines: [
                "Client -> Server: SYN (seq=100)",
                "Server -> Client: SYN-ACK (seq=500, ack=101)",
                "Client -> Server: ACK (ack=501)",
                "Status: ESTABLISHED (2-way stream open)",
              ],
              activeCodeLine: 3,
              metrics: [
                { label: "State", value: "ESTABLISHED", tone: "mint" },
                { label: "Handshake Cost", value: "1 RTT", tone: "butter" },
              ],
              sceneState: {
                nodes: [
                  {
                    id: "client",
                    label: "Client",
                    sublabel: "ESTABLISHED",
                    value: "ack=501",
                    gridX: 0,
                    gridY: 1,
                    style: "mint",
                    emphasis: "active",
                  },
                  {
                    id: "net",
                    label: "Duplex Pipe",
                    sublabel: "Reliable Stream",
                    value: "OPEN",
                    gridX: 2,
                    gridY: 1,
                    style: "butter",
                    emphasis: "normal",
                  },
                  {
                    id: "server",
                    label: "Server",
                    sublabel: "ESTABLISHED",
                    value: "READY",
                    gridX: 4,
                    gridY: 1,
                    style: "mint",
                    emphasis: "active",
                  },
                ],
                arrows: [
                  {
                    id: "arr_ack_1",
                    from: "client",
                    to: "net",
                    style: "mint",
                    animateDraw: true,
                  },
                  {
                    id: "arr_ack_2",
                    from: "net",
                    to: "server",
                    label: "ACK 501",
                    style: "mint",
                    animateDraw: true,
                  },
                ],
                packets: [
                  {
                    id: "pkt_ack",
                    arrowId: "arr_ack_2",
                    label: "ACK 501",
                    color: "mint",
                  },
                ],
                callouts: [
                  {
                    targetNodeId: "server",
                    text: "Connection ESTABLISHED!",
                    tone: "mint",
                  },
                ],
              },
              checkpoint: null,
            },
          ],
        },
        {
          moduleId: "cs304_mod_stack",
          title: "TCP/IP 4-Layer Encapsulation",
          summary:
            "See each protocol layer wrap your HTTP request with its own header as it travels down the stack.",
          slideNumbers: [12, 13, 14],
          visualType: "isometric_stack",
          flashcards: [],
          steps: [
            {
              stepIndex: 0,
              badge: "STEP",
              heading: "Application layer creates the payload",
              explanation:
                "Your browser builds an HTTP `GET /notes` message at the top **Application Layer**. It knows nothing about MAC addresses or cables yet.",
              callout: {
                type: "KEY IDEA",
                text: "Each layer hides lower-level details behind a clean header envelope.",
              },
              codeLines: [
                "L4 App:       [ HTTP GET /notes ]",
                "L3 Transport: + TCP Ports & Seq",
                "L2 Internet:  + Src/Dst IP",
                "L1 Link:      + Ethernet Frame",
              ],
              activeCodeLine: 0,
              metrics: [{ label: "Active Layer", value: "Application", tone: "coral" }],
              sceneState: {
                nodes: [
                  {
                    id: "layer_link",
                    label: "Link Layer",
                    sublabel: "Ethernet / Wi-Fi",
                    value: "Frame",
                    gridX: 1,
                    gridY: 1,
                    gridZ: 0,
                    style: "cream",
                    emphasis: "dimmed",
                  },
                  {
                    id: "layer_ip",
                    label: "Internet Layer",
                    sublabel: "IPv4 / IPv6 Routing",
                    value: "Packet",
                    gridX: 1,
                    gridY: 1,
                    gridZ: 1,
                    style: "lavender",
                    emphasis: "dimmed",
                  },
                  {
                    id: "layer_tcp",
                    label: "Transport Layer",
                    sublabel: "TCP Ports + Seq",
                    value: "Segment",
                    gridX: 1,
                    gridY: 1,
                    gridZ: 2,
                    style: "butter",
                    emphasis: "dimmed",
                  },
                  {
                    id: "layer_app",
                    label: "Application Layer",
                    sublabel: "HTTP / TLS",
                    value: "Message",
                    gridX: 1,
                    gridY: 1,
                    gridZ: 3,
                    style: "coral_hatch",
                    emphasis: "active",
                  },
                ],
                arrows: [
                  {
                    id: "arr_down_1",
                    from: "layer_app",
                    to: "layer_tcp",
                    style: "coral",
                  },
                ],
                packets: [
                  {
                    id: "pkt_encap_1",
                    arrowId: "arr_down_1",
                    label: "HTTP",
                    color: "coral",
                  },
                ],
                callouts: [
                  {
                    targetNodeId: "layer_app",
                    text: "Starts as raw HTTP bytes",
                    tone: "coral",
                  },
                ],
              },
              checkpoint: null,
            },
            {
              stepIndex: 1,
              badge: "READ",
              heading: "Transport adds ports & reliability",
              explanation:
                "The **Transport Layer** slides in to stamp Source/Destination Ports (like `:443`) and TCP sequence numbers so lost segments can be retransmitted.",
              callout: {
                type: "TIP",
                text: "Ports pick the exact app on a machine; IP addresses pick the machine.",
              },
              codeLines: [
                "L4 App:       [ HTTP GET /notes ]",
                "L3 Transport: + TCP Ports & Seq",
                "L2 Internet:  + Src/Dst IP",
                "L1 Link:      + Ethernet Frame",
              ],
              activeCodeLine: 1,
              metrics: [{ label: "Active Layer", value: "Transport (TCP)", tone: "butter" }],
              sceneState: {
                nodes: [
                  {
                    id: "layer_link",
                    label: "Link Layer",
                    sublabel: "Ethernet / Wi-Fi",
                    value: "Frame",
                    gridX: 1,
                    gridY: 1,
                    gridZ: 0,
                    style: "cream",
                    emphasis: "dimmed",
                  },
                  {
                    id: "layer_ip",
                    label: "Internet Layer",
                    sublabel: "IPv4 / IPv6 Routing",
                    value: "Packet",
                    gridX: 1,
                    gridY: 1,
                    gridZ: 1,
                    style: "lavender",
                    emphasis: "normal",
                  },
                  {
                    id: "layer_tcp",
                    label: "Transport Layer",
                    sublabel: "TCP Ports + Seq",
                    value: "Segment",
                    gridX: 1,
                    gridY: 1,
                    gridZ: 2,
                    style: "coral_hatch",
                    emphasis: "active",
                  },
                  {
                    id: "layer_app",
                    label: "Application Layer",
                    sublabel: "HTTP / TLS",
                    value: "Message",
                    gridX: 1,
                    gridY: 1,
                    gridZ: 3,
                    style: "mint",
                    emphasis: "dimmed",
                  },
                ],
                arrows: [
                  {
                    id: "arr_down_2",
                    from: "layer_tcp",
                    to: "layer_ip",
                    style: "coral",
                  },
                ],
                packets: [
                  {
                    id: "pkt_encap_2",
                    arrowId: "arr_down_2",
                    label: "TCP+HTTP",
                    color: "butter",
                  },
                ],
                callouts: [],
              },
              checkpoint: {
                checkpointId: "cp_cs304_click_ip",
                kind: "click_node",
                prompt:
                  "Click the stack slab responsible for routing packets across networks using IP addresses.",
                targetNodeId: "layer_ip",
                hint: "Look right below the Transport Layer slab.",
                explanationOnReveal:
                  "The Internet Layer wraps the TCP segment in an IP packet carrying source and destination IP addresses for global routing.",
                slideNumber: 13,
              },
            },
          ],
        },
      ],
    },
    {
      folderId: "cs304_f2",
      folderTitle: "02 · Scaling & Load Balancers",
      modules: [
        {
          moduleId: "cs304_mod_lb",
          title: "Round-Robin vs. Least Connections",
          summary:
            "See why blind Round-Robin overloads slow servers while Least Connections keeps queues balanced.",
          slideNumbers: [22, 23, 24],
          visualType: "isometric_compare",
          flashcards: [],
          steps: [
            {
              stepIndex: 0,
              badge: "COMPARE",
              heading: "Stateless rotation vs live load awareness",
              explanation:
                "**Round-Robin** hands requests out 1-2-1-2 even when Server A is stuck on a heavy query. **Least Connections** checks active queues first and routes the next request to the quieter server.",
              callout: {
                type: "KEY IDEA",
                text: "Use Least Connections whenever request durations vary wildly.",
              },
              codeLines: [
                "// Round-Robin: next = (i + 1) % N",
                "// Least-Conn:  pick min(activeConns)",
                "route(req) -> Server B (1 active)",
              ],
              activeCodeLine: 1,
              metrics: [
                { label: "RR Tail Latency", value: "High (p99)", tone: "coral" },
                { label: "Least-Conn", value: "Balanced", tone: "mint" },
              ],
              sceneState: {
                compareLabels: {
                  left: "Round-Robin",
                  right: "Least Connections",
                },
                nodes: [
                  {
                    id: "rr_lb",
                    label: "RR LB",
                    value: "next=A",
                    gridX: 0,
                    gridY: 1,
                    group: "left",
                    style: "butter",
                    emphasis: "normal",
                  },
                  {
                    id: "rr_a",
                    label: "Srv A (Busy)",
                    value: "9 jobs",
                    gridX: 1,
                    gridY: 0,
                    group: "left",
                    style: "rose",
                    emphasis: "active",
                  },
                  {
                    id: "rr_b",
                    label: "Srv B (Idle)",
                    value: "1 job",
                    gridX: 1,
                    gridY: 2,
                    group: "left",
                    style: "cream",
                    emphasis: "dimmed",
                  },
                  {
                    id: "lc_lb",
                    label: "LC LB",
                    value: "min=B",
                    gridX: 3,
                    gridY: 1,
                    group: "right",
                    style: "mint",
                    emphasis: "normal",
                  },
                  {
                    id: "lc_a",
                    label: "Srv A (Busy)",
                    value: "9 jobs",
                    gridX: 4,
                    gridY: 0,
                    group: "right",
                    style: "cream",
                    emphasis: "dimmed",
                  },
                  {
                    id: "lc_b",
                    label: "Srv B (Idle)",
                    value: "1 job",
                    gridX: 4,
                    gridY: 2,
                    group: "right",
                    style: "coral_hatch",
                    emphasis: "active",
                  },
                ],
                arrows: [
                  {
                    id: "arr_rr",
                    from: "rr_lb",
                    to: "rr_a",
                    style: "coral",
                  },
                  {
                    id: "arr_lc",
                    from: "lc_lb",
                    to: "lc_b",
                    style: "mint",
                  },
                ],
                packets: [
                  {
                    id: "pkt_rr",
                    arrowId: "arr_rr",
                    label: "req",
                    color: "coral",
                  },
                  {
                    id: "pkt_lc",
                    arrowId: "arr_lc",
                    label: "req",
                    color: "mint",
                  },
                ],
                callouts: [
                  {
                    targetNodeId: "lc_b",
                    text: "Routed to quietest server",
                    tone: "mint",
                  },
                ],
              },
              checkpoint: null,
            },
            {
              stepIndex: 1,
              badge: "COST",
              heading: "Explain the trade-off in your own words",
              explanation:
                "Least Connections avoids hot spots when some requests take 5ms and others take 2 seconds, at the tiny cost of tracking each backend's open connection count.",
              callout: {
                type: "TIP",
                text: "Mention uneven request durations or busy servers in your answer!",
              },
              codeLines: [
                "activeConns[A] = 9  // heavy export",
                "activeConns[B] = 1  // fast lookup",
                "pick = argmin(activeConns) // -> B",
              ],
              activeCodeLine: 2,
              metrics: [
                { label: "Tracking Cost", value: "1 counter/srv", tone: "butter" },
                { label: "Queue Balance", value: "Optimal", tone: "mint" },
              ],
              sceneState: {
                compareLabels: {
                  left: "Round-Robin",
                  right: "Least Connections",
                },
                nodes: [
                  {
                    id: "rr_a",
                    label: "Srv A Queue",
                    value: "10 jobs",
                    gridX: 1,
                    gridY: 1,
                    group: "left",
                    style: "rose",
                    emphasis: "active",
                  },
                  {
                    id: "lc_b",
                    label: "Srv B Queue",
                    value: "2 jobs",
                    gridX: 4,
                    gridY: 1,
                    group: "right",
                    style: "mint",
                    emphasis: "active",
                  },
                ],
                arrows: [],
                packets: [],
                callouts: [
                  {
                    targetNodeId: "rr_a",
                    text: "Overloaded queue",
                    tone: "coral",
                  },
                ],
              },
              checkpoint: {
                checkpointId: "cp_cs304_short_lb",
                kind: "short_answer",
                prompt:
                  "In one sentence, when does Least Connections beat Round-Robin?",
                expectedAnswer:
                  "When requests take uneven or varying amounts of time so Round-Robin would pile work onto already busy servers.",
                hint: "Think about what happens when some requests are slow/heavy and others are fast.",
                explanationOnReveal:
                  "Least Connections wins whenever request processing times vary unevenly — it avoids piling new traffic onto servers still busy with slow requests.",
                slideNumber: 24,
              },
            },
          ],
        },
      ],
    },
  ],
};

const DEMO_MATH210_BLUEPRINT: VisualLessonBlueprint = {
  pdfId: "demo-math210-gradient",
  schemaVersion: VISUAL_LESSON_SCHEMA_VERSION,
  title: "MATH210 · Gradient Descent & Loss Landscapes",
  isFlatSingleModule: false,
  hasStudyContent: true,
  skippedLogisticsCount: 4,
  folders: [
    {
      folderId: "math210_f1",
      folderTitle: "01 · Loss Surfaces & Update Rule",
      modules: [
        {
          moduleId: "math210_mod_formula",
          title: "The Gradient Descent Rule",
          summary:
            "Tap every symbol in the update equation and watch the parameter step smoothly down the loss valley.",
          slideNumbers: [5, 6, 7],
          visualType: "math_intuition",
          flashcards: [],
          steps: [
            {
              stepIndex: 0,
              badge: "FORMULA",
              heading: "Read the slope, then step opposite",
              explanation:
                "The gradient $\\nabla J(\\theta_t)$ points **uphill** toward higher error. Putting a minus sign in front flips our step **downhill** toward lower loss!",
              callout: {
                type: "KEY IDEA",
                text: "Steeper slope = bigger natural push; near the valley floor, the gradient shrinks to 0.",
              },
              codeLines: [
                "grad = compute_gradient(theta)",
                "step = alpha * grad",
                "theta = theta - step",
              ],
              activeCodeLine: 0,
              metrics: [
                { label: "Loss J(θ)", value: "0.94 -> 0.52", tone: "coral" },
                { label: "Step Size α", value: "0.10", tone: "butter" },
              ],
              sceneState: {
                nodes: [
                  { id: "gd_0", label: "θ₀ Start", gridX: 0, gridY: 0, style: "cream" },
                  { id: "gd_1", label: "θ₁ Step 1", gridX: 1, gridY: 0, style: "coral_hatch" },
                  { id: "gd_2", label: "θ₂ Step 2", gridX: 2, gridY: 0, style: "butter" },
                  { id: "gd_3", label: "θ₃ Near Min", gridX: 3, gridY: 0, style: "mint" },
                  { id: "gd_4", label: "θ* Min", gridX: 4, gridY: 0, style: "mint" },
                ],
                arrows: [],
                packets: [],
                callouts: [],
                mathSpec: {
                  equationLatex:
                    "\\theta_{t+1} = \\theta_t - \\alpha \\nabla J(\\theta_t)",
                  tokens: [
                    {
                      symbolLatex: "\\theta_t",
                      name: "Current Weight",
                      meaning:
                        "Where our model parameter currently stands on the loss landscape before taking the next step.",
                      color: "lavender",
                      linkedNodeId: "gd_0",
                    },
                    {
                      symbolLatex: "\\alpha",
                      name: "Learning Rate",
                      meaning:
                        "Controls how big each downhill step is. Too tiny crawls; too huge overshoots the valley!",
                      color: "butter",
                      linkedNodeId: "gd_1",
                    },
                    {
                      symbolLatex: "\\nabla J(\\theta_t)",
                      name: "Gradient Slope",
                      meaning:
                        "Points in the direction of steepest **increase** in loss, so subtracting it moves us downhill.",
                      color: "coral",
                      linkedNodeId: "gd_1",
                    },
                    {
                      symbolLatex: "\\theta_{t+1}",
                      name: "Updated Weight",
                      meaning:
                        "Our new, lower-loss parameter position closer to the valley minimum $\\theta^*$.",
                      color: "mint",
                      linkedNodeId: "gd_4",
                    },
                  ],
                  plotType: "curve_descent",
                  plotValues: [0.94, 0.56, 0.29, 0.12, 0.05],
                  plotLabels: ["θ₀", "θ₁", "θ₂", "θ₃", "θ*"],
                  activePlotIndex: 1,
                },
              },
              checkpoint: null,
            },
            {
              stepIndex: 1,
              badge: "KEY IDEA",
              heading: "Steps naturally shrink near the minimum",
              explanation:
                "Even with a fixed learning rate $\\alpha$, as the curve flattens out near $\\theta^*$, the gradient magnitude $|\\nabla J(\\theta_t)|$ shrinks — automatically braking our descent!",
              callout: {
                type: "TIP",
                text: "Click the point on the loss curve that reaches the lowest error minimum!",
              },
              codeLines: [
                "for t in range(steps):",
                "  grad = compute_gradient(theta)",
                "  theta = theta - alpha * grad",
                "  # |grad| -> 0 at minimum",
              ],
              activeCodeLine: 3,
              metrics: [
                { label: "Gradient |∇J|", value: "≈ 0.02", tone: "mint" },
                { label: "Status", value: "Converged", tone: "mint" },
              ],
              sceneState: {
                nodes: [
                  { id: "gd_0", label: "θ₀ Start", gridX: 0, gridY: 0, style: "cream" },
                  { id: "gd_1", label: "θ₁ Step 1", gridX: 1, gridY: 0, style: "cream" },
                  { id: "gd_2", label: "θ₂ Step 2", gridX: 2, gridY: 0, style: "butter" },
                  { id: "gd_3", label: "θ₃ Near Min", gridX: 3, gridY: 0, style: "mint" },
                  { id: "gd_4", label: "θ* Minimum", gridX: 4, gridY: 0, style: "mint" },
                ],
                arrows: [],
                packets: [],
                callouts: [],
                mathSpec: {
                  equationLatex:
                    "|\\Delta \\theta_t| = \\alpha \\cdot |\\nabla J(\\theta_t)| \\to 0",
                  tokens: [
                    {
                      symbolLatex: "|\\Delta \\theta_t|",
                      name: "Actual Step Size",
                      meaning:
                        "Distance moved on iteration $t$. Shrinks automatically as the slope flattens.",
                      color: "mint",
                      linkedNodeId: "gd_4",
                    },
                    {
                      symbolLatex: "|\\nabla J(\\theta_t)|",
                      name: "Slope Steepness",
                      meaning:
                        "Large high up on the valley wall, and zero right at the bottom minimum $\\theta^*$.",
                      color: "coral",
                      linkedNodeId: "gd_0",
                    },
                  ],
                  plotType: "curve_descent",
                  plotValues: [0.94, 0.56, 0.29, 0.12, 0.05],
                  plotLabels: ["θ₀", "θ₁", "θ₂", "θ₃", "θ*"],
                  activePlotIndex: 4,
                },
              },
              checkpoint: {
                checkpointId: "cp_math210_click_min",
                kind: "click_node",
                prompt:
                  "Click the milestone dot on the curve that reaches the valley minimum ($\\theta^*$).",
                targetNodeId: "gd_4",
                hint: "Look at the rightmost, lowest dot on the descent curve labeled `θ*`.",
                explanationOnReveal:
                  "At `θ*` (the lowest point of the valley), the loss is minimized and the gradient slope approaches zero.",
                slideNumber: 7,
              },
            },
            {
              stepIndex: 2,
              badge: "STEP",
              heading: "How step magnitudes decay over iterations",
              explanation:
                "Viewing each iteration's gradient update size as 3D bars shows the classic exponential decay: bold early progress followed by gentle fine-tuning near the minimum.",
              callout: {
                type: "KEY IDEA",
                text: "Exponentially shrinking bars signal healthy convergence without oscillation.",
              },
              codeLines: [
                "step_0 = 0.42  # steep wall",
                "step_1 = 0.25",
                "step_2 = 0.14",
                "step_3 = 0.06  # settling in",
              ],
              activeCodeLine: 3,
              metrics: [{ label: "Convergence", value: "Smooth Decay", tone: "mint" }],
              sceneState: {
                nodes: [
                  { id: "bar_0", label: "t=0", gridX: 0, gridY: 0, style: "coral_hatch" },
                  { id: "bar_1", label: "t=1", gridX: 1, gridY: 0, style: "butter" },
                  { id: "bar_2", label: "t=2", gridX: 2, gridY: 0, style: "lavender" },
                  { id: "bar_3", label: "t=3", gridX: 3, gridY: 0, style: "mint" },
                  { id: "bar_4", label: "t=4", gridX: 4, gridY: 0, style: "mint" },
                ],
                arrows: [],
                packets: [],
                callouts: [],
                mathSpec: {
                  equationLatex:
                    "\\|\\theta_t - \\theta^*\\| \\le (1 - \\alpha L)^t \\|\\theta_0 - \\theta^*\\|",
                  tokens: [
                    {
                      symbolLatex: "(1 - \\alpha L)^t",
                      name: "Contraction Factor",
                      meaning:
                        "Each step multiplies the remaining distance to $\\theta^*$ by a number smaller than 1 when $\\alpha$ is tuned well.",
                      color: "coral",
                      linkedNodeId: "bar_1",
                    },
                    {
                      symbolLatex: "\\theta_0 - \\theta^*",
                      name: "Initial Error",
                      meaning:
                        "How far our starting guess began from the true optimal parameter.",
                      color: "lavender",
                      linkedNodeId: "bar_0",
                    },
                  ],
                  plotType: "bar_weights",
                  plotValues: [0.42, 0.25, 0.14, 0.08, 0.03],
                  plotLabels: ["t=0", "t=1", "t=2", "t=3", "t=4"],
                  activePlotIndex: 1,
                },
              },
              checkpoint: null,
            },
          ],
        },
        {
          moduleId: "math210_mod_compare",
          title: "Steady vs. Huge Learning Rate",
          summary:
            "Compare a well-tuned learning rate gliding into the minimum against an oversized rate bouncing across the canyon.",
          slideNumbers: [14, 15],
          visualType: "isometric_compare",
          flashcards: [],
          steps: [
            {
              stepIndex: 0,
              badge: "COMPARE",
              heading: "Smooth landing vs. wild overshoot",
              explanation:
                "With a steady $\\alpha = 0.05$, every update moves cleanly closer to the valley floor. With a huge $\\alpha = 1.8$, each step jumps past the minimum to an even higher wall on the opposite side!",
              callout: {
                type: "TRAP",
                text: "If your training loss suddenly explodes to NaN, your learning rate is too high.",
              },
              codeLines: [
                "alpha_good = 0.05  # converges",
                "alpha_huge = 1.80  # overshoots!",
              ],
              activeCodeLine: 1,
              metrics: [
                { label: "Steady α=0.05", value: "Converges", tone: "mint" },
                { label: "Huge α=1.8", value: "Diverges!", tone: "coral" },
              ],
              sceneState: {
                compareLabels: {
                  left: "Steady α = 0.05",
                  right: "Huge α = 1.8",
                },
                nodes: [
                  {
                    id: "good_start",
                    label: "Start",
                    value: "J=4.0",
                    gridX: 0,
                    gridY: 0,
                    group: "left",
                    style: "butter",
                    emphasis: "normal",
                  },
                  {
                    id: "good_min",
                    label: "Valley Min",
                    value: "J=0.1",
                    gridX: 1,
                    gridY: 1,
                    group: "left",
                    style: "mint",
                    emphasis: "active",
                  },
                  {
                    id: "bad_l",
                    label: "Left Wall",
                    value: "J=4.0",
                    gridX: 3,
                    gridY: 0,
                    group: "right",
                    style: "rose",
                    emphasis: "normal",
                  },
                  {
                    id: "bad_r",
                    label: "Higher Wall!",
                    value: "J=9.2",
                    gridX: 4,
                    gridY: 1,
                    group: "right",
                    style: "coral_hatch",
                    emphasis: "active",
                  },
                ],
                arrows: [
                  {
                    id: "arr_good",
                    from: "good_start",
                    to: "good_min",
                    label: "smooth",
                    style: "mint",
                  },
                  {
                    id: "arr_bad",
                    from: "bad_l",
                    to: "bad_r",
                    label: "overshoot!",
                    curved: true,
                    style: "coral",
                  },
                ],
                packets: [
                  {
                    id: "pkt_good",
                    arrowId: "arr_good",
                    label: "α=0.05",
                    color: "mint",
                  },
                  {
                    id: "pkt_bad",
                    arrowId: "arr_bad",
                    label: "BOOM",
                    color: "coral",
                  },
                ],
                callouts: [
                  {
                    targetNodeId: "bad_r",
                    text: "Loss climbs higher!",
                    tone: "coral",
                  },
                ],
              },
              checkpoint: null,
            },
            {
              stepIndex: 1,
              badge: "KEY IDEA",
              heading: "Diagnosing your learning rate quickly",
              explanation:
                "Watch the loss curve over the first few epochs: flat and sluggish means $\\alpha$ is too tiny; zig-zagging upward means $\\alpha$ is too large.",
              callout: {
                type: "TIP",
                text: "A great default habit: cut $\\alpha$ by 10x whenever loss oscillates.",
              },
              codeLines: [
                "if loss_exploding: alpha *= 0.1",
                "elif too_slow:     alpha *= 3.0",
              ],
              activeCodeLine: 0,
              metrics: [{ label: "Fix for Overshoot", value: "Lower α", tone: "butter" }],
              sceneState: {
                compareLabels: {
                  left: "Steady α = 0.05",
                  right: "Huge α = 1.8",
                },
                nodes: [
                  {
                    id: "good_min",
                    label: "Converged",
                    value: "J=0.04",
                    gridX: 1,
                    gridY: 1,
                    group: "left",
                    style: "mint",
                    emphasis: "active",
                  },
                  {
                    id: "bad_r",
                    label: "Diverged",
                    value: "J=NaN",
                    gridX: 4,
                    gridY: 1,
                    group: "right",
                    style: "rose",
                    emphasis: "active",
                  },
                ],
                arrows: [],
                packets: [],
                callouts: [
                  {
                    targetNodeId: "good_min",
                    text: "Smoothly settled at min",
                    tone: "mint",
                  },
                ],
              },
              checkpoint: {
                checkpointId: "cp_math210_mc_lr",
                kind: "multiple_choice",
                prompt:
                  "Your loss jumps from `1.4 -> 3.8 -> 12.6 -> NaN` across the first 4 steps. What is the best first fix?",
                options: [
                  "Decrease the learning rate α (e.g. divide by 10).",
                  "Increase the learning rate α so it moves faster.",
                  "Switch the minus sign to a plus sign in the update rule.",
                  "Remove the gradient term completely.",
                ],
                correctOptionIndex: 0,
                hint: "Exploding loss is the classic fingerprint of overshooting across the valley walls.",
                explanationOnReveal:
                  "Reducing $\\alpha$ shortens each step so the optimizer stops leaping over the valley floor into steeper walls.",
                slideNumber: 15,
              },
            },
          ],
        },
      ],
    },
    {
      folderId: "math210_f2",
      folderTitle: "02 · Optimization Mastery",
      modules: [
        {
          moduleId: "math210_mod_cards",
          title: "Momentum & SGD Flashcards",
          summary:
            "Review the key exam definitions for saddle points, momentum, and mini-batch stochastic gradient descent.",
          slideNumbers: [22, 25, 28],
          visualType: "flashcard_deck",
          steps: [],
          flashcards: [
            {
              cardId: "fc_math210_1",
              frontQuestion: "Why is a **saddle point** tricky for plain gradient descent?",
              backAnswer:
                "At a saddle point, the gradient $\\nabla J(\\theta) = 0$ even though the surface curves downward in at least one direction — so plain gradient descent can stall on the flat ridge.",
              examTip: "Adding momentum or mini-batch noise helps roll right off saddle plateaus.",
              slideNumber: 22,
            },
            {
              cardId: "fc_math210_2",
              frontQuestion: "How does **Momentum** speed up narrow ravines?",
              backAnswer:
                "Momentum keeps an exponentially decaying average of past gradients: $v_t = \\beta v_{t-1} + \\nabla J(\\theta_t)$. Opposite zig-zag gradients cancel out while consistent downhill gradients add up!",
              examTip: "Typical $\\beta$ is $0.9$ — like a heavy bowling ball rolling downhill.",
              slideNumber: 25,
            },
            {
              cardId: "fc_math210_3",
              frontQuestion: "Why do we use **Mini-Batch SGD** instead of full-dataset batch gradient descent?",
              backAnswer:
                "Computing the exact gradient over millions of samples for a single step is painfully slow. Mini-batches (e.g., 32–256 examples) give fast, frequent updates plus mild noise that helps escape sharp local minima.",
              examTip: "Mini-batch SGD balances GPU parallelism with fast parameter updates.",
              slideNumber: 28,
            },
          ],
        },
      ],
    },
  ],
};

const DEMO_BLUEPRINTS: Record<string, VisualLessonBlueprint> = {
  "demo-cs201-pointers": DEMO_CS201_BLUEPRINT,
  "demo-cs304-tcp": DEMO_CS304_BLUEPRINT,
  "demo-math210-gradient": DEMO_MATH210_BLUEPRINT,
};

export function isDemoLectureId(lectureId: string): boolean {
  return Object.prototype.hasOwnProperty.call(DEMO_BLUEPRINTS, lectureId);
}

export function getDemoVisualLessonResponse(
  lectureId: string
): VisualLessonReadyResponse | null {
  const blueprint = DEMO_BLUEPRINTS[lectureId];
  if (!blueprint) return null;

  const moduleCount = blueprint.folders.reduce(
    (sum, f) => sum + f.modules.length,
    0
  );
  const totalSteps = blueprint.folders.reduce(
    (sum, f) => sum + f.modules.reduce((ms, m) => ms + m.steps.length, 0),
    0
  );
  const totalFlashcards = blueprint.folders.reduce(
    (sum, f) => sum + f.modules.reduce((ms, m) => ms + m.flashcards.length, 0),
    0
  );

  return {
    status: "ready",
    blueprint,
    progress: createEmptyVisualLessonProgress(),
    meta: {
      cached: true,
      schemaVersion: VISUAL_LESSON_SCHEMA_VERSION,
      promptVersion: VISUAL_LESSON_PROMPT_VERSION,
      modelUsed: "demo-prebuilt",
      providerUsed: "demo",
      hasStudyContent: blueprint.hasStudyContent,
      isFlatSingleModule: blueprint.isFlatSingleModule,
      folderCount: blueprint.folders.length,
      moduleCount,
      totalSteps,
      totalFlashcards,
      updatedAt: new Date().toISOString(),
    },
  };
}

/**
 * Builds a complete synthetic `LectureDetailResponse` for Demo Mode lecture IDs
 * so `/lectures/demo-cs201-pointers` works seamlessly with zero backend calls.
 */
export function getDemoLectureDetail(
  lectureId: string
): LectureDetailResponse | null {
  const sample = SAMPLE_LECTURES.find((l) => l.id === lectureId);
  const blueprint = DEMO_BLUEPRINTS[lectureId];
  if (!sample || !blueprint) return null;

  const slides: SlideDetail[] = [];
  let slideIdx = 1;
  for (const folder of blueprint.folders) {
    for (const mod of folder.modules) {
      const targetSlideNum = mod.slideNumbers[0] ?? slideIdx;
      slides.push({
        id: `${lectureId}-slide-${targetSlideNum}-${slideIdx}`,
        slideNumber: targetSlideNum,
        slideCategory: "study_content",
        isBlank: false,
        hasEmbeddedVisual: true,
        isIncrementalReveal: false,
        ocrUsed: false,
        imageUrl: null,
        rawText: `**${mod.title}**\n${mod.summary}\nKey takeaway: ${sample.keyTakeaway}`,
        diagramDescription: mod.steps[0]?.explanation ?? mod.summary,
        equationsLatex: mod.steps
          .map((s) => s.sceneState.mathSpec?.equationLatex)
          .filter((eq): eq is string => Boolean(eq)),
        tablesMarkdown: [],
      });
      slideIdx += 1;
    }
  }

  return {
    lecture: {
      id: sample.id,
      title: `${sample.courseCode} · ${sample.title}`,
      originalFileName: `${sample.courseCode.toLowerCase()}-${sample.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")}.pdf`,
      fileSizeBytes: 2_450_000,
      totalSlides: sample.totalSlides,
      processedSlides: sample.totalSlides,
      skippedLogisticsSlides: sample.skippedLogisticsSlides,
      uploadStatus: "uploaded",
      processingStatus: "ready",
      errorMessage: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
    pdfUrl: null,
    slides,
  };
}

/**
 * Local deterministic checkpoint evaluator for Demo Mode so judges and visitors
 * can test `click_node`, `multiple_choice`, `short_answer`, and the 3-attempt
 * `Show Solution & Continue` safety valve without signing in.
 */
export function gradeDemoCheckpoint(
  blueprint: VisualLessonBlueprint,
  currentProgress: VisualLessonProgressState,
  req: SubmitCheckpointRequest
): SubmitCheckpointResponse {
  const mod = blueprint.folders
    .flatMap((f) => f.modules)
    .find((m) => m.moduleId === req.moduleId);
  const step = mod?.steps[req.stepIndex];
  const checkpoint = step?.checkpoint;

  const stepKey = makeVisualStepKey(req.moduleId, req.stepIndex);
  const prevAttempts = currentProgress.checkpointAttempts[stepKey] ?? 0;

  if (!checkpoint) {
    return {
      passed: true,
      score: 100,
      feedback: "Ready to continue!",
      hint: "",
      attempts: prevAttempts,
      canRevealSolution: false,
      unlocked: true,
      progress: currentProgress,
    };
  }

  if (req.revealSolution) {
    const unlockedSet = Array.from(
      new Set([...currentProgress.unlockedCheckpoints, stepKey])
    );
    const nextProgress: VisualLessonProgressState = {
      ...currentProgress,
      unlockedCheckpoints: unlockedSet,
      updatedAt: new Date().toISOString(),
    };
    return {
      passed: false,
      score: 0,
      feedback: "Solution revealed — you can continue to the next step.",
      hint: "",
      attempts: prevAttempts,
      canRevealSolution: false,
      unlocked: true,
      explanation: checkpoint.explanationOnReveal,
      progress: nextProgress,
    };
  }

  const nextAttempt = prevAttempts + 1;
  let passed = false;
  let score = 0;
  let feedback = "";

  if (checkpoint.kind === "click_node") {
    passed = req.selectedNodeId === checkpoint.targetNodeId;
    score = passed ? 100 : 0;
    feedback = passed
      ? "Boom. You clicked the exact right block!"
      : "Not that block — take a peek at the hint and try another one.";
  } else if (checkpoint.kind === "multiple_choice") {
    passed = req.selectedOptionIndex === checkpoint.correctOptionIndex;
    score = passed ? 100 : 0;
    feedback = passed
      ? "Nailed it! You've got this concept down."
      : "Close! Check the hint below and give it another shot.";
  } else {
    const userLower = (req.answerText ?? "").toLowerCase();
    const expectedWords = (checkpoint.expectedAnswer ?? "")
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 4);
    const matched = expectedWords.filter((w) => userLower.includes(w));
    const ratio =
      expectedWords.length > 0 ? matched.length / expectedWords.length : 0;
    passed = userLower.trim().length >= 12 && (ratio >= 0.25 || matched.length >= 2);
    score = passed ? Math.min(100, Math.max(78, Math.round(ratio * 130))) : 45;
    feedback = passed
      ? "Awesome intuition — you captured the exact core trade-off!"
      : "Good start! Try connecting how varying request times or busy servers affect the queue.";
  }

  const nextUnlocked = passed
    ? Array.from(new Set([...currentProgress.unlockedCheckpoints, stepKey]))
    : currentProgress.unlockedCheckpoints;

  const unlocked = passed || nextUnlocked.includes(stepKey);
  const canRevealSolution =
    !unlocked && nextAttempt >= MAX_CHECKPOINT_ATTEMPTS_BEFORE_REVEAL;

  const nextProgress: VisualLessonProgressState = {
    ...currentProgress,
    checkpointAttempts: {
      ...currentProgress.checkpointAttempts,
      [stepKey]: nextAttempt,
    },
    unlockedCheckpoints: nextUnlocked,
    updatedAt: new Date().toISOString(),
  };

  return {
    passed,
    score,
    feedback,
    hint: passed ? "" : checkpoint.hint,
    attempts: nextAttempt,
    canRevealSolution,
    unlocked,
    ...(unlocked ? { explanation: checkpoint.explanationOnReveal } : {}),
    progress: nextProgress,
  };
}
