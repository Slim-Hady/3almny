import {
  CHEAT_SHEET_PROMPT_VERSION,
  CHEAT_SHEET_SCHEMA_VERSION,
  type CheatSheetContent,
  type GetCheatSheetResponse,
} from "@/lib/cheatsheet/types";
import { getDemoLectureDetail } from "@/lib/demo/demo-visual-lessons";
import type {
  GetSlideChatResponse,
  SendSlideChatRequest,
  SendSlideChatResponse,
  SlideChatMessageDto,
} from "@/lib/slide-chat/types";
import {
  SUMMARY_DETAILED_PROMPT_VERSION,
  SUMMARY_FAST_PROMPT_VERSION,
  SUMMARY_SCHEMA_VERSION,
  type DetailedSummaryContent,
  type FastSummaryContent,
  type GetSummaryStateResponse,
} from "@/lib/summary/types";

const DEMO_UPDATED_AT = "2026-10-15T12:00:00.000Z";

// ============================================================================
// 1. DEMO SUMMARIES (DETAILED & FAST) — ALL 3 DEMO LECTURES
// ============================================================================

interface DemoSummaryRecord {
  detailed: DetailedSummaryContent;
  fast: FastSummaryContent;
}

const DEMO_SUMMARIES: Record<string, DemoSummaryRecord> = {
  "demo-cs201-pointers": {
    detailed: {
      title: "CS201 · Memory & Pointers",
      overview:
        "This lecture demystifies how C/C++ programs organize variables in numbered memory slots, how pointers store and dereference addresses instead of duplicating values, when to choose the stack versus the heap, and how disciplined ownership prevents dangling pointers, double frees, and silent memory leaks.",
      logisticsNote:
        "Slides 1–5 cover syllabus milestones, Lab 3 starter repo links, and TA office hours (Tue/Thu 2–4 PM). Midterm 1 covers pointer tracing through Slide 24.",
      estimatedReadMinutes: 7,
      sections: [
        {
          slideNumbers: [6, 7, 8, 9],
          primaryImageSlide: 6,
          heading: "How Pointers Store and Follow Memory Addresses",
          simpleExplanation:
            "Every variable in RAM lives inside a fixed, numbered byte slot—just like a locker with a permanent street address. When you declare `int x = 42`, the runtime writes the binary value `42` into an address such as `0x102`. A pointer variable `int* p = &x` does not copy `42`; instead, it stores the address `0x102` inside its own locker. Applying the dereference operator `*p` follows that stored address back to slot `0x102`, allowing both reads (`int y = *p`) and in-place mutations (`*p = 99`) without passing bulky copies around.",
          diagramWalkthrough:
            "Looking at the memory strip on Slide 6, read left to right across slots `101` through `105`: slot `102` holds the integer value `42` labeled `x`, while slot `104` holds the address `102` labeled `p`. The curved arrow leaving `p` terminates directly on slot `102`, visually proving why writing `*p = 99` updates `x` in place while `p` itself still holds `102`.",
          keyBullets: [
            "The address-of operator `&x` yields the starting memory address of `x`, never its numeric value.",
            "The dereference operator `*p` jumps to the address stored inside `p` and reads or writes the target cell.",
            "Pointer arithmetic scales by element size: `p + k` advances by $k \\times \\text{sizeof}(T)$ bytes, not $k$ raw bytes.",
            "Passing a pointer to a function allows in-place mutation and avoids $O(n)$ struct or array copying.",
            "Always initialize pointers to a valid address or `nullptr`—an uninitialized wild pointer causes undefined behavior.",
          ],
          equationsLatex: [
            "\\text{addr}(a[i]) = \\text{base}(a) + i \\cdot \\text{sizeof}(T)",
            "\\text{If } p = \\&x,\\quad *p \\equiv x \\quad\\text{and}\\quad \\&(*p) \\equiv p",
          ],
          examTip:
            "Professors love tracing questions that swap `p = q` (re-points `p` to `q`'s target) vs. `*p = *q` (copies the value at `q` into `p`'s target without moving either arrow). Draw the boxes and arrows on scratch paper!",
        },
        {
          slideNumbers: [14, 15, 16],
          primaryImageSlide: 14,
          heading: "Stack vs. Heap Allocation Lifetimes and Trade-Offs",
          simpleExplanation:
            "Programs split runtime memory into two distinct arenas with opposite trade-offs: the stack and the heap. The call stack works like a strict LIFO tray of function frames—allocating a local variable simply shifts the stack pointer register in $O(1)$ time, and returning from the function automatically reclaims every local variable in that frame. The heap is a large, unstructured pool allocated on demand via `malloc`/`new` whose memory survives across function calls until you explicitly call `free`/`delete`. Because heap blocks outlive their creating function, you trade automatic cleanup and cache locality for dynamic sizing and cross-frame persistence.",
          diagramWalkthrough:
            "In the side-by-side memory layout on Slide 14, the Stack grows downward from high addresses with tightly packed, contiguous frames (`main` -> `helper`), whereas the Heap grows upward from low addresses with variable-sized blocks managed by a free-list allocator. Notice the red danger arrow showing a stack frame disappearing upon `return`, which immediately invalidates any pointer still aiming inside it.",
          keyBullets: [
            "Stack allocation is deterministic and lightning-fast ($O(1)$ pointer bump), with automatic cleanup when scope exits.",
            "Stack size is tightly bounded (typically 1–8 MB), so deep recursion or huge local arrays trigger a stack overflow.",
            "Heap allocation supports runtime-determined sizes and lifetimes that outlive the creating function.",
            "Every `malloc`/`new` must have exactly one matching `free`/`delete`, otherwise memory leaks accumulate.",
            "Returning the address of a local stack variable (`return &local;`) creates an immediate dangling pointer.",
          ],
          equationsLatex: [
            "T_{\\text{stack alloc}} = O(1), \\qquad \\text{Memory Leak} \\iff \\#\\text{alloc} > \\#\\text{free}",
          ],
          examTip:
            "Spot the classic bug trap: a function allocates `int buf[100]` on the stack and returns `buf`. Even if the value prints correctly once by luck, it is undefined behavior because that stack frame was popped.",
        },
        {
          slideNumbers: [21, 22, 24],
          primaryImageSlide: 21,
          heading: "Dangling Pointers, Double Frees, and Null-Guard Hygiene",
          simpleExplanation:
            "Most catastrophic C/C++ memory crashes stem from pointers outliving the memory they point to. Calling `free(p)` hands the heap block back to the OS allocator, yet the pointer variable `p` still holds the stale numeric address—making it a dangling pointer. Dereferencing `p` afterwards causes use-after-free corruption, and calling `free(p)` a second time corrupts the allocator's internal free list (double free). Setting `p = nullptr` immediately after freeing and checking `if (p != nullptr)` before dereferencing eliminates both classes of bugs cleanly.",
          diagramWalkthrough:
            "The lifecycle state diagram on Slide 21 traces a heap block through three states: Allocated (green), Freed-with-Stale-Pointer (coral hazard where `p` still points into reclaimed memory), and Safe-Nulled (ink box where `p = nullptr` breaks the stale arrow before any second free can run).",
          keyBullets: [
            "`free(p)` releases the pointed-to heap memory, NOT the pointer variable `p` itself.",
            "Use-after-free happens when you read or write `*p` after the block was freed; values may silently change if another allocation reuses that slot.",
            "Double free (`free(p); free(p);`) corrupts heap metadata and is a major security vulnerability.",
            "`free(nullptr)` is guaranteed safe (a no-op) in C and C++, which makes `p = nullptr` after `free(p)` an airtight safeguard.",
            "In modern C++, RAII smart pointers (`std::unique_ptr`) automate deterministic `delete` at scope exit.",
          ],
          equationsLatex: [
            "\\text{Safe Release Pattern: } \\text{free}(p);\\; p \\leftarrow \\text{nullptr};",
          ],
          examTip:
            "Exam multiple-choice questions frequently ask what `free(nullptr)` does. Remember: it is a guaranteed safe no-op—it does NOT crash!",
        },
      ],
    },
    fast: {
      title: "CS201 · Memory & Pointers (3-Min Rapid Review)",
      estimatedReadMinutes: 3,
      logisticsNote:
        "Slides 1–5 are course logistics/office hours. Midterm 1 tests Slides 6–24.",
      topics: [
        {
          topicNumber: 1,
          headline: "Addresses, `&`, and Dereferencing `*`",
          slideRange: "Slides 6–9",
          takeaways: [
            "`&x` returns the memory address of `x`; `*p` follows the address stored in `p`.",
            "Changing `*p = 99` mutates `x` in place without changing what address `p` stores.",
            "Pointer addition `p + i` moves by $i \\cdot \\text{sizeof}(T)$ bytes.",
          ],
          equationsLatex: ["\\text{addr}(a[i]) = \\text{base}(a) + i \\cdot \\text{sizeof}(T)"],
          examSignal: "High-frequency pointer trace: distinguish `p = q` vs `*p = *q`.",
        },
        {
          topicNumber: 2,
          headline: "Stack vs. Heap Memory Arenas",
          slideRange: "Slides 14–16",
          takeaways: [
            "Stack: $O(1)$ LIFO frames, auto-freed on return, small fixed limit.",
            "Heap: dynamic lifetime/size via `malloc`/`new`, requires manual `free`/`delete`.",
            "Never return `&localVar` from a function—its stack frame dies on return.",
          ],
          equationsLatex: ["T_{\\text{stack}} = O(1)"],
          examSignal: "Classic comparison table & bug-spotting question.",
        },
        {
          topicNumber: 3,
          headline: "Dangling Pointers, Leaks & Double Free",
          slideRange: "Slides 21–24",
          takeaways: [
            "Memory leak: losing the last pointer to a heap block before calling `free`.",
            "Dangling pointer: pointer still holding an address after `free(p)`.",
            "Always set `p = nullptr` right after `free(p)`; `free(nullptr)` is a safe no-op.",
          ],
          equationsLatex: [],
          examSignal: "Watch for `free(p)` followed by dereferencing `*p` or second `free(p)`.",
        },
      ],
    },
  },

  "demo-cs304-tcp": {
    detailed: {
      title: "CS304 · TCP Handshake & Load Balancers",
      overview:
        "This lecture connects transport-layer reliability to production web architecture: how TCP's 3-way handshake synchronizes sequence numbers before data flows, how packets travel down and up the 4-layer TCP/IP stack, and how L4/L7 load balancers distribute requests cleanly under uneven workloads.",
      logisticsNote:
        "Slides 1–3 cover Wireshark lab setup and Project 2 deadline (Friday 11:59 PM). Slides 59–62 are wrap-up references.",
      estimatedReadMinutes: 8,
      sections: [
        {
          slideNumbers: [4, 5, 6, 7],
          primaryImageSlide: 4,
          heading: "The TCP Three-Way Handshake (SYN → SYN-ACK → ACK)",
          simpleExplanation:
            "Before a client and server exchange a single HTTP byte over TCP, both endpoints must prove they can send and receive packets and agree on starting sequence numbers. First, the client transmits a `SYN` segment carrying its random Initial Sequence Number (`ISN = x`) and enters `SYN_SENT`. Second, the server replies with `SYN-ACK`, acknowledging `x + 1` while announcing its own `ISN = y` and moving to `SYN_RECEIVED`. Third, the client sends `ACK` with `ack = y + 1` (which can already piggyback the first application payload), moving both sides into `ESTABLISHED` after exactly 1.5 round-trip times before server-side response arrival.",
          diagramWalkthrough:
            "Follow the diagonal packet-hop timeline on Slide 4 from top to bottom: the first arrow shoots right (`SYN, seq = x`), the middle arrow rebounds left (`SYN-ACK, seq = y, ack = x + 1`), and the final arrow confirms right (`ACK, seq = x + 1, ack = y + 1`). Notice the vertical gap between arrow 1 and arrow 2 equals one full RTT.",
          keyBullets: [
            "Every `SYN` flag consumes 1 phantom sequence number, which is why the reply acknowledges `x + 1` even with 0 payload bytes.",
            "Randomizing Initial Sequence Numbers prevents old delayed segments from earlier connections from corrupting new streams.",
            "Connection setup costs 1 full RTT before the client can send its HTTP request (1.5 RTT before the server sees the final ACK).",
            "A SYN flood attack exploits `SYN_RECEIVED` by sending forged `SYN` packets without completing step 3, exhausting server backlog queues (mitigated via SYN cookies).",
            "Unlike TCP, UDP skips the handshake completely—zero setup latency, but no delivery or ordering guarantees.",
          ],
          equationsLatex: [
            "\\text{Client SYN: } \\text{seq} = x \\;\\longrightarrow\\; \\text{Server SYN-ACK: } \\text{seq} = y,\\; \\text{ack} = x + 1",
            "\\text{Client ACK: } \\text{seq} = x + 1,\\; \\text{ack} = y + 1 \\qquad (\\text{Setup Delay} = 1\\text{ RTT before request})",
          ],
          examTip:
            "Exams routinely give `Client ISN = 1000` and `Server ISN = 5000`, then ask for the exact `seq` and `ack` numbers of all three segments plus the first 200-byte HTTP GET. Don't forget: `SYN` increments `ack` by `+1`, and data increments `ack` by `+len(payload)`!",
        },
        {
          slideNumbers: [12, 13, 14],
          primaryImageSlide: 12,
          heading: "TCP/IP 4-Layer Encapsulation and Header Wrapping",
          simpleExplanation:
            "Each layer in the TCP/IP stack solves one clean responsibility and wraps the layer above it with its own header—just like putting a letter inside nested envelopes. The Application layer generates raw data (e.g., `GET /index.html`), the Transport layer prepends TCP source/destination ports and sequence numbers to create a Segment, the Internet layer adds source/destination IP addresses to form a Packet, and the Link layer wraps MAC addresses plus a CRC trailer to emit a Frame onto the wire. At the receiver, each layer strips only its matching header and hands the inner payload upward (decapsulation).",
          diagramWalkthrough:
            "Slide 12 stacks the four horizontal layers (Application → Transport → Internet → Link) like nested Russian dolls. Moving down the sender side appends `[Link Hdr | IP Hdr | TCP Hdr | Payload | FCS]` outward from the core data; moving up the receiver peels one outer layer off at each step.",
          keyBullets: [
            "Standard PDU names matter on exams: Application = Message/Data, Transport = Segment, Internet = Packet/Datagram, Link = Frame.",
            "Routers inspect up to Layer 3 (IP header) to forward across networks, rewriting only the Layer 2 MAC addresses at every hop.",
            "TCP ports (Layer 4) multiplex multiple apps on one host, while IP addresses (Layer 3) identify hosts across subnets.",
            "Header overhead reduces effective throughput: standard IPv4 (20B) + TCP (20B) consumes 40 bytes per 1500-byte Ethernet MTU frame.",
          ],
          equationsLatex: [
            "\\text{MSS} = \\text{MTU} - \\text{IP}_{\\text{hdr}} - \\text{TCP}_{\\text{hdr}} = 1500 - 20 - 20 = 1460\\text{ bytes}",
          ],
          examTip:
            "Know what changes at each router hop: Source/Dest MAC addresses change at every link hop, while Source/Dest IP addresses stay end-to-end (absent NAT).",
        },
        {
          slideNumbers: [22, 23, 24],
          primaryImageSlide: 22,
          heading: "L4 vs. L7 Load Balancing & Traffic Splitting Algorithms",
          simpleExplanation:
            "When a single backend server saturates, a load balancer sits in front of a server pool to spread incoming requests and mask node failures via active health checks. A Layer-4 (Transport) load balancer routes solely on IP + TCP port without decrypting TLS or parsing HTTP, giving ultra-high throughput and low latency. A Layer-7 (Application) load balancer terminates TCP/TLS and inspects HTTP paths, headers, and cookies—enabling smart routing like sending `/api/video` to media servers and `/api/auth` to auth nodes. Choosing the right dispatch algorithm matters just as much: Round-Robin assumes equal request cost, whereas Least-Connections prevents slow queries from piling up on one overloaded worker.",
          diagramWalkthrough:
            "On Slide 22, compare the two traffic-routing topologies: under Round-Robin, Request 4 still hits Server A even though Server A is stuck running a 5-second database query; under Least-Connections, the balancer checks active in-flight counters (`A=3, B=1, C=0`) and immediately steers the packet to idle Server C.",
          keyBullets: [
            "Round-Robin works great for fast, uniform stateless requests, but causes tail-latency spikes when job durations vary wildly.",
            "Least-Connections tracks active open requests per worker and excels when request processing times are heterogeneous.",
            "L4 load balancers offer raw speed and pass-through TLS; L7 load balancers enable URL/header routing, caching, and SSL termination.",
            "Active health checks (`GET /healthz`) automatically evict failed backends from the rotation pool before users see 502 errors.",
            "Consistent hashing pins related keys (e.g., user sessions or cache shards) to the same backend with minimal remapping when nodes join or leave.",
          ],
          equationsLatex: [
            "\\text{Worker}^* = \\arg\\min_{i \\in \\text{Healthy}} \\text{ActiveConnections}(i)",
          ],
          examTip:
            "If an exam scenario mentions 'requests take anywhere from 10ms to 8 seconds', Round-Robin is the trap answer—pick Least-Connections (or Weighted Least-Connections for unequal server hardware).",
        },
      ],
    },
    fast: {
      title: "CS304 · TCP Handshake & Load Balancers (3-Min Rapid Review)",
      estimatedReadMinutes: 3,
      logisticsNote: "Slides 1–3 are Wireshark setup & Project 2 logistics.",
      topics: [
        {
          topicNumber: 1,
          headline: "TCP 3-Way Handshake Sequence Math",
          slideRange: "Slides 4–7",
          takeaways: [
            "`SYN (seq=x)` → `SYN-ACK (seq=y, ack=x+1)` → `ACK (seq=x+1, ack=y+1)`.",
            "Both `SYN` flags consume 1 sequence number even with zero payload.",
            "Costs 1 RTT before client sends data; SYN floods mitigated by SYN cookies.",
          ],
          equationsLatex: ["\\text{ack}_{\\text{server}} = x + 1, \\quad \\text{ack}_{\\text{client}} = y + 1"],
          examSignal: "Almost guaranteed seq/ack numbering trace on exams.",
        },
        {
          topicNumber: 2,
          headline: "4-Layer TCP/IP Encapsulation & MSS",
          slideRange: "Slides 12–14",
          takeaways: [
            "PDUs top-down: Data → Segment (TCP) → Packet (IP) → Frame (Ethernet).",
            "Routers rewrite Layer 2 MAC addresses per hop; Layer 3 IPs stay end-to-end.",
            "Standard Ethernet MSS is $1500 - 20 - 20 = 1460$ bytes.",
          ],
          equationsLatex: ["\\text{MSS} = \\text{MTU} - 40 = 1460\\text{ B}"],
          examSignal: "MAC vs IP rewrite at router hops is a classic MCQ trap.",
        },
        {
          topicNumber: 3,
          headline: "L4 vs. L7 Load Balancing & Scheduling",
          slideRange: "Slides 22–24",
          takeaways: [
            "L4 routes by IP/Port (fast, no HTTP parsing); L7 routes by URL/headers/cookies.",
            "Round-Robin fails on uneven query times; Least-Connections adapts dynamically.",
            "Health checks automatically remove crashed backends from the pool.",
          ],
          equationsLatex: [],
          examSignal: "Pick Least-Connections whenever request durations vary widely.",
        },
      ],
    },
  },

  "demo-math210-gradient": {
    detailed: {
      title: "MATH210 · Gradient Descent & Loss Landscapes",
      overview:
        "This lecture builds geometric and algebraic intuition for optimizing differentiable loss functions: how the gradient vector points steepest uphill so stepping opposite goes downhill, why the learning rate controls stability versus speed, and how momentum and mini-batch SGD navigate ravines and saddle points in high dimensions.",
      logisticsNote:
        "Slides 1–4 cover Problem Set 4 Python notebook instructions and review session times.",
      estimatedReadMinutes: 6,
      sections: [
        {
          slideNumbers: [5, 6, 7],
          primaryImageSlide: 5,
          heading: "Loss Surfaces, Gradients, and the Core Update Rule",
          simpleExplanation:
            "Training a model means finding parameter weights $\\theta$ that minimize a loss function $L(\\theta)$. At any point on the loss surface, the gradient vector $\\nabla L(\\theta)$ collects every partial derivative and always points in the direction of steepest ascent—straight uphill. To decrease loss as rapidly as possible locally, Gradient Descent steps in the exact opposite direction, scaled by a positive learning rate $\\eta$. On a convex bowl, repeating this simple subtraction marches smoothly toward the global minimum where $\\nabla L(\\theta^*) = 0$.",
          diagramWalkthrough:
            "Inspect the parabolic loss bowl on Slide 5: at the starting point on the right wall, the tangent slope $\\frac{dL}{d\\theta} > 0$ points up-right, so subtracting $\\eta \\nabla L(\\theta)$ pushes $\\theta$ leftward toward the bottom valley. As $\\theta$ approaches the valley floor, the tangent flattens and step sizes shrink automatically even with a fixed $\\eta$.",
          keyBullets: [
            "The gradient $\\nabla L(\\theta)$ is perpendicular to contour level curves and points strictly in the direction of steepest increase.",
            "Stepping along $-\\nabla L(\\theta)$ guarantees local loss decrease for sufficiently small $\\eta > 0$ (by first-order Taylor expansion).",
            "At any local minimum, maximum, or saddle point, the gradient vanishes ($\\nabla L(\\theta) = \\mathbf{0}$)—so zero gradient alone does not prove optimality!",
            "Convex functions guarantee every stationary point with $\\nabla L(\\theta) = 0$ is a global minimum.",
          ],
          equationsLatex: [
            "\\theta_{t+1} = \\theta_t - \\eta \\nabla L(\\theta_t)",
            "L(\\theta - \\eta \\nabla L(\\theta)) \\approx L(\\theta) - \\eta \\|\\nabla L(\\theta)\\|_2^2 < L(\\theta)",
          ],
          examTip:
            "Watch the sign! Writing $\\theta_{t+1} = \\theta_t + \\eta \\nabla L(\\theta_t)$ performs gradient ASCENT (maximizing loss). Also be ready to compute 1–2 hand iterations on $L(\\theta) = (\\theta - 3)^2$.",
        },
        {
          slideNumbers: [14, 15],
          primaryImageSlide: 14,
          heading: "Learning Rate Stability Bounds and Zigzag Divergence",
          simpleExplanation:
            "The learning rate $\\eta$ is the single most sensitive hyperparameter in optimization. If $\\eta$ is tiny, updates barely move and training stalls for thousands of iterations; if $\\eta$ is too large, each step leaps straight across the valley onto a higher point on the opposite wall, triggering explosive oscillation. For a quadratic bowl $L(\\theta) = \\frac{1}{2} a \\theta^2$ (or any $L$-smooth function with maximum curvature $\\lambda_{\\max}$), convergence requires $\\eta < \\frac{2}{a}$ (equivalently $\\eta < \\frac{2}{\\lambda_{\\max}}$). In elongated elliptical valleys, the steep axis forces a tiny $\\eta$, causing slow zigzagging along the flat axis.",
          diagramWalkthrough:
            "Slide 14 places two trajectories side-by-side on the identical quadratic curve: the left curve ($\\eta = 0.2$) steps smoothly down into the basin in 5 hops, while the right curve ($\\eta = 1.15 > 2/a$) bounces back and forth across the axis with strictly increasing amplitude until it diverges off the chart.",
          keyBullets: [
            "For $L(\\theta) = \\frac{1}{2} a \\theta^2$, the exact update factor is $\\theta_{t+1} = (1 - \\eta a)\\theta_t$.",
            "Convergence requires $|1 - \\eta a| < 1 \\iff 0 < \\eta < \\frac{2}{a}$.",
            "At $\\eta = \\frac{1}{a}$, quadratic descent hits the exact minimum in a single step; for $\\frac{1}{a} < \\eta < \\frac{2}{a}$ it overshoots with damped oscillation.",
            "High condition number $\\kappa = \\lambda_{\\max} / \\lambda_{\\min}$ causes narrow ravines where vanilla GD zigzags violently.",
          ],
          equationsLatex: [
            "\\theta_{t+1} = (1 - \\eta a)\\theta_t \\implies \\text{Converges} \\iff 0 < \\eta < \\frac{2}{a}",
            "\\kappa = \\frac{\\lambda_{\\max}(H)}{\\lambda_{\\min}(H)}",
          ],
          examTip:
            "Memorize the exact quadratic stability cutoff $\\eta < \\frac{2}{a}$ (or $\\eta < \\frac{2}{L_{\\text{smooth}}}$). Professors love plugging in $L(w) = 4w^2$ (so $a = 8$, max stable $\\eta < 0.25$)—don't forget the factor of $\\frac{1}{2}$ in $\\frac{1}{2}aw^2$!",
        },
        {
          slideNumbers: [22, 25, 28],
          primaryImageSlide: 22,
          heading: "Momentum, Mini-Batch SGD, and Escaping Plateaus",
          simpleExplanation:
            "Vanilla batch gradient descent suffers from two practical bottlenecks on real datasets: computing the full gradient over millions of samples per step is prohibitively slow, and flat plateaus or narrow canyons trap small steps. Mini-batch SGD estimates the gradient using a random subset of $B$ examples per update—dramatically accelerating steps per second while injecting helpful gradient noise that nudges parameters out of shallow local traps and saddle points. Adding Polyak Momentum maintains an exponentially weighted velocity vector $v_t$ that cancels opposing cross-valley oscillations while building speed along consistent downhill directions.",
          diagramWalkthrough:
            "On Slide 22, observe the contour ravine: vanilla GD (thin dashed line) bounces repeatedly between the steep north/south walls, while Momentum (bold lavender path) averages out the opposite vertical gradients and glides swiftly along the horizontal trough toward the star minimum.",
          keyBullets: [
            "Batch GD uses all $N$ samples (exact gradient, slow); Pure SGD uses $B=1$ (fast, very noisy); Mini-batch SGD ($B=32\\text{–}256$) balances hardware parallelism and variance.",
            "Mini-batch gradient is an unbiased estimator of the true full-batch gradient: $\\mathbb{E}[g_{\\text{batch}}] = \\nabla L(\\theta)$.",
            "Momentum damps high-curvature oscillations and accelerates across low-curvature plateaus using $\\beta \\in [0.8, 0.99]$.",
            "Decreasing learning rate schedules (step decay or cosine annealing) help noisy SGD settle cleanly at the bottom of the basin.",
          ],
          equationsLatex: [
            "v_{t+1} = \\beta v_t + \\nabla L(\\theta_t), \\qquad \\theta_{t+1} = \\theta_t - \\eta v_{t+1}",
            "\\nabla L_B(\\theta) = \\frac{1}{|B|} \\sum_{i \\in B} \\nabla \\ell_i(\\theta)",
          ],
          examTip:
            "Remember why SGD noise isn't purely bad: in non-convex deep networks, gradient noise helps escape saddle points and favors flatter minima that generalize better.",
        },
      ],
    },
    fast: {
      title: "MATH210 · Gradient Descent & Loss Landscapes (3-Min Rapid Review)",
      estimatedReadMinutes: 3,
      logisticsNote: "Slides 1–4 cover Problem Set 4 Python setup.",
      topics: [
        {
          topicNumber: 1,
          headline: "Gradient Direction & Core Update Rule",
          slideRange: "Slides 5–7",
          takeaways: [
            "$\\nabla L(\\theta)$ points steepest uphill; step along $-\\nabla L(\\theta)$ to descend.",
            "Zero gradient occurs at minima, maxima, AND saddle points—check convexity/Hessian.",
            "Update rule: $\\theta_{t+1} = \\theta_t - \\eta \\nabla L(\\theta_t)$.",
          ],
          equationsLatex: ["\\theta_{t+1} = \\theta_t - \\eta \\nabla L(\\theta_t)"],
          examSignal: "Be ready to compute 2 manual descent steps without sign errors.",
        },
        {
          topicNumber: 2,
          headline: "Learning Rate Convergence Cutoff",
          slideRange: "Slides 14–15",
          takeaways: [
            "Too small $\\eta$ crawls; too big $\\eta$ bounces across the bowl and diverges.",
            "For $L(\\theta) = \\frac{1}{2}a\\theta^2$, convergence requires $0 < \\eta < 2/a$.",
            "Ill-conditioned ravines (high $\\kappa = \\lambda_{\\max}/\\lambda_{\\min}$) force slow zigzagging.",
          ],
          equationsLatex: ["0 < \\eta < \\frac{2}{a}"],
          examSignal: "Watch the factor of 2 when converting $L(w) = cw^2 \\implies a = 2c$.",
        },
        {
          topicNumber: 3,
          headline: "Momentum & Mini-Batch SGD",
          slideRange: "Slides 22–28",
          takeaways: [
            "Mini-batch SGD gives an unbiased gradient estimate at $O(|B|)$ cost per step.",
            "Momentum accumulates velocity $v_t$, canceling zigzag and speeding through plateaus.",
            "SGD noise helps escape saddle points; decay $\\eta$ late in training to settle.",
          ],
          equationsLatex: ["v_{t+1} = \\beta v_t + \\nabla L(\\theta_t)"],
          examSignal: "Expect a comparison of Batch GD vs Mini-batch SGD vs Momentum.",
        },
      ],
    },
  },
};

// ============================================================================
// 2. DEMO CHEAT SHEETS — ALL 5 CATEGORIES + STRUCTURED COMPARISON TABLES
// ============================================================================

const DEMO_CHEAT_SHEETS: Record<string, CheatSheetContent> = {
  "demo-cs201-pointers": {
    title: "CS201 · Memory & Pointers",
    subtitle: "High-Yield Formulas, Memory Rules, Comparisons & Exam Traps",
    cards: [
      {
        id: "cs201_c1",
        category: "formula",
        title: "Pointer Arithmetic & Address Math",
        slideRef: "Slides 6–9",
        bullets: [
          "Adding `k` advances by `k * sizeof(T)` bytes, never raw bytes.",
          "Array indexing `a[i]` is identical to `*(a + i)`.",
          "Pointer subtraction `p2 - p1` yields element count, not byte gap.",
        ],
        equationsLatex: [
          "\\text{addr}(a[i]) = \\text{base}(a) + i \\cdot \\text{sizeof}(T)",
        ],
      },
      {
        id: "cs201_c2",
        category: "definition",
        title: "Core Pointer Operators",
        slideRef: "Slides 6–8",
        bullets: [
          "`&x` (Address-of): returns memory address of variable `x`.",
          "`*p` (Dereference): accesses value stored at address inside `p`.",
          "`int* p = &x`: declares pointer `p` storing `x`'s locker number.",
          "`nullptr`: sentinel address `0x0` meaning 'points to nothing'.",
        ],
        equationsLatex: ["*(\\&x) \\equiv x"],
      },
      {
        id: "cs201_c3",
        category: "exam_trap",
        title: "`p = q` vs. `*p = *q` Trap",
        slideRef: "Slides 8–9",
        bullets: [
          "`p = q` moves pointer `p`'s arrow to target `q`'s cell (aliasing).",
          "`*p = *q` copies value from `q`'s target into `p`'s target.",
          "Returning `&localVar` from a function is always UB (stack popped).",
          "`free(nullptr)` is a safe no-op—it does NOT crash!",
        ],
        equationsLatex: [],
      },
      {
        id: "cs201_c4",
        category: "comparison",
        title: "Stack vs. Heap Allocation",
        slideRef: "Slides 14–16",
        bullets: [
          "Choose Stack for small fixed-scope locals; Heap for dynamic lifetimes.",
        ],
        equationsLatex: [],
        comparison: {
          leftLabel: "Stack",
          rightLabel: "Heap",
          rows: [
            { aspect: "Speed", left: "O(1) pointer shift", right: "Slower free-list search" },
            { aspect: "Cleanup", left: "Automatic on return", right: "Manual free() / delete" },
            { aspect: "Capacity", left: "Small (1–8 MB)", right: "Large (available RAM)" },
            { aspect: "Failure", left: "Stack overflow", right: "Leak / fragmentation" },
          ],
        },
      },
      {
        id: "cs201_c5",
        category: "steps",
        title: "Safe Heap Lifecycle Checklist",
        slideRef: "Slides 21–24",
        bullets: [
          "1. Allocate: `int* p = (int*)malloc(n * sizeof(int));`",
          "2. Null-check: verify `p != nullptr` before reading/writing `*p`.",
          "3. Release once: call `free(p)` when ownership ends.",
          "4. Null-guard: set `p = nullptr` immediately to block double-free.",
        ],
        equationsLatex: [],
      },
      {
        id: "cs201_c6",
        category: "exam_trap",
        title: "Three Fatal Heap Bugs",
        slideRef: "Slides 21–24",
        bullets: [
          "Memory Leak: reassigning `p` before calling `free(p)`.",
          "Dangling Pointer: using `*p` after `free(p)` already ran.",
          "Double Free: calling `free(p)` twice corrupts allocator metadata.",
        ],
        equationsLatex: [],
      },
    ],
    quickChecklist: [
      "Can I trace `p = q` vs `*p = *q` with box-and-arrow diagrams without guessing?",
      "Did I multiply index offsets by `sizeof(T)` in pointer arithmetic questions?",
      "Does every `malloc`/`new` have one matching `free`/`delete` + `p = nullptr`?",
      "Did I verify no function returns a pointer to a local stack variable?",
    ],
  },

  "demo-cs304-tcp": {
    title: "CS304 · TCP Handshake & Load Balancers",
    subtitle: "Sequence Math, Encapsulation, L4/L7 Trade-Offs & Exam Traps",
    cards: [
      {
        id: "cs304_c1",
        category: "steps",
        title: "TCP 3-Way Handshake Sequence",
        slideRef: "Slides 4–7",
        bullets: [
          "1. Client → Server: `SYN`, `seq = x` (state: `SYN_SENT`).",
          "2. Server → Client: `SYN-ACK`, `seq = y`, `ack = x + 1` (`SYN_RCVD`).",
          "3. Client → Server: `ACK`, `seq = x + 1`, `ack = y + 1` (`ESTABLISHED`).",
          "Setup costs 1 RTT before client sends first HTTP payload.",
        ],
        equationsLatex: ["\\text{ack}_{\\text{next}} = \\text{seq}_{\\text{rcvd}} + \\max(1_{\\text{SYN/FIN}}, \\text{len})"],
      },
      {
        id: "cs304_c2",
        category: "formula",
        title: "Ethernet MSS & Overhead Math",
        slideRef: "Slides 12–14",
        bullets: [
          "Default Ethernet MTU = 1500 bytes.",
          "Standard IPv4 header = 20B; TCP header = 20B (40B total).",
          "MSS caps payload per TCP segment to avoid IP fragmentation.",
        ],
        equationsLatex: ["\\text{MSS} = \\text{MTU} - 20 - 20 = 1460\\text{ B}"],
      },
      {
        id: "cs304_c3",
        category: "definition",
        title: "TCP/IP 4-Layer PDU Names",
        slideRef: "Slides 12–14",
        bullets: [
          "Layer 4 (Application): HTTP/DNS Message.",
          "Layer 3 (Transport): TCP Segment / UDP Datagram (Ports).",
          "Layer 2 (Internet): IP Packet (End-to-End IPs).",
          "Layer 1 (Link): Ethernet Frame (Per-Hop MACs + CRC).",
        ],
        equationsLatex: [],
      },
      {
        id: "cs304_c4",
        category: "comparison",
        title: "L4 vs. L7 Load Balancers",
        slideRef: "Slides 22–24",
        bullets: [
          "Trade raw packet forwarding speed against HTTP-aware routing.",
        ],
        equationsLatex: [],
        comparison: {
          leftLabel: "Layer 4 (TCP)",
          rightLabel: "Layer 7 (HTTP)",
          rows: [
            { aspect: "Inspects", left: "IP + TCP/UDP port", right: "URL, headers, cookies" },
            { aspect: "TLS", left: "Pass-through", right: "Terminates & re-encrypts" },
            { aspect: "Speed", left: "Ultra-fast, low CPU", right: "Higher CPU overhead" },
            { aspect: "Smart Route", left: "Pool-level only", right: "/api vs /static routing" },
          ],
        },
      },
      {
        id: "cs304_c5",
        category: "comparison",
        title: "Round-Robin vs. Least-Conn",
        slideRef: "Slides 22–24",
        bullets: [
          "Match scheduling policy to workload duration variance.",
        ],
        equationsLatex: [],
        comparison: {
          leftLabel: "Round-Robin",
          rightLabel: "Least-Connections",
          rows: [
            { aspect: "State", left: "Stateless cyclic index", right: "Tracks active requests" },
            { aspect: "Best For", left: "Uniform fast requests", right: "Varying query times" },
            { aspect: "Risk", left: "Piles slow jobs on 1 node", right: "Slight counter overhead" },
          ],
        },
      },
      {
        id: "cs304_c6",
        category: "exam_trap",
        title: "Top Networking Exam Traps",
        slideRef: "Slides 5, 13, 23",
        bullets: [
          "`SYN` increments `ack` by `+1` even though payload length is 0!",
          "Routers rewrite MAC addresses every hop, NOT IP addresses.",
          "SYN flood targets `SYN_RECEIVED` backlog—fixed by SYN cookies.",
          "Health checks must verify app readiness, not just open TCP sockets.",
        ],
        equationsLatex: [],
      },
    ],
    quickChecklist: [
      "Can I compute exact `seq` & `ack` values for SYN, SYN-ACK, ACK, and the first data segment?",
      "Do I know which header fields change at every router hop (MAC) vs stay fixed (IP)?",
      "Can I justify L4 vs L7 and Round-Robin vs Least-Connections for a system scenario?",
      "Did I verify MSS = MTU - IP header - TCP header = 1460 bytes?",
    ],
  },

  "demo-math210-gradient": {
    title: "MATH210 · Gradient Descent & Loss Landscapes",
    subtitle: "Update Equations, Stability Cutoffs, SGD Variants & Exam Traps",
    cards: [
      {
        id: "math210_c1",
        category: "formula",
        title: "Core Gradient Descent Rule",
        slideRef: "Slides 5–7",
        bullets: [
          "Gradient points steepest uphill; subtract to move downhill.",
          "Step magnitude scales linearly with both $\\eta$ and slope size.",
          "Converges to global min automatically when $L$ is convex.",
        ],
        equationsLatex: ["\\theta_{t+1} = \\theta_t - \\eta \\nabla L(\\theta_t)"],
      },
      {
        id: "math210_c2",
        category: "formula",
        title: "Quadratic Stability Cutoff",
        slideRef: "Slides 14–15",
        bullets: [
          "For $L(\\theta) = \\frac{1}{2}a\\theta^2$, each step multiplies error by $(1 - \\eta a)$.",
          "Optimal 1-step learning rate: $\\eta^* = 1/a$.",
          "Overshoots & diverges whenever $\\eta \\ge 2/a$.",
        ],
        equationsLatex: [
          "0 < \\eta < \\frac{2}{a} \\qquad (\\text{or } \\eta < \\frac{2}{\\lambda_{\\max}})",
        ],
      },
      {
        id: "math210_c3",
        category: "definition",
        title: "Stationary Points & Curvature",
        slideRef: "Slides 5–7, 15",
        bullets: [
          "Stationary point: $\\nabla L(\\theta) = 0$ (min, max, OR saddle).",
          "Saddle point: curves up in one axis, down in another.",
          "Condition number $\\kappa = \\lambda_{\\max}/\\lambda_{\\min}$ measures valley stretch.",
        ],
        equationsLatex: ["\\kappa = \\frac{\\lambda_{\\max}(H)}{\\lambda_{\\min}(H)}"],
      },
      {
        id: "math210_c4",
        category: "formula",
        title: "Polyak Momentum Update",
        slideRef: "Slides 22–28",
        bullets: [
          "Maintains rolling velocity $v_t$ with decay $\\beta \\in [0.8, 0.99]$.",
          "Cancels opposite ravine zigzags; accelerates across flat plateaus.",
        ],
        equationsLatex: [
          "v_{t+1} = \\beta v_t + \\nabla L(\\theta_t), \\quad \\theta_{t+1} = \\theta_t - \\eta v_{t+1}",
        ],
      },
      {
        id: "math210_c5",
        category: "comparison",
        title: "Batch GD vs. Mini-Batch SGD",
        slideRef: "Slides 22–28",
        bullets: [
          "Mini-batch SGD trades exact gradients for speed and saddle escape.",
        ],
        equationsLatex: [],
        comparison: {
          leftLabel: "Full-Batch GD",
          rightLabel: "Mini-Batch SGD",
          rows: [
            { aspect: "Samples/Step", left: "All N examples", right: "Batch B (32–256)" },
            { aspect: "Gradient", left: "Exact, zero noise", right: "Unbiased, noisy" },
            { aspect: "Step Cost", left: "O(N) — slow", right: "O(B) — fast GPU" },
            { aspect: "Saddles", left: "Can stall flat", right: "Noise escapes traps" },
          ],
        },
      },
      {
        id: "math210_c6",
        category: "exam_trap",
        title: "Classic Optimization Exam Traps",
        slideRef: "Slides 6, 14, 25",
        bullets: [
          "`+` instead of `-` in update rule climbs UPHILL (gradient ascent).",
          "$L(w) = 4w^2$ has $a = 8$ (NOT $4$), so max stable $\\eta < 2/8 = 0.25$!",
          "$\\nabla L(\\theta) = 0$ does NOT guarantee a minimum—check saddle points.",
          "Fixed $\\eta$ in noisy SGD bounces near bottom; decay $\\eta$ to converge.",
        ],
        equationsLatex: [],
      },
    ],
    quickChecklist: [
      "Did I double-check the MINUS sign in $\\theta_{t+1} = \\theta_t - \\eta \\nabla L(\\theta_t)$?",
      "For $L(w) = c w^2$, did I rewrite it as $\\frac{1}{2}(2c)w^2$ before computing $\\eta < 2/a$?",
      "Can I explain geometrically why Momentum speeds up narrow ravines?",
      "Do I remember that $\\nabla L = 0$ can be a saddle point in non-convex landscapes?",
    ],
  },
};

// ============================================================================
// 3. PUBLIC DEMO GETTERS
// ============================================================================

export function getDemoSummaryState(
  lectureId: string
): GetSummaryStateResponse | null {
  const record = DEMO_SUMMARIES[lectureId];
  if (!record) return null;

  return {
    lectureId,
    detailed: {
      summary: record.detailed,
      meta: {
        cached: true,
        mode: "DETAILED",
        schemaVersion: SUMMARY_SCHEMA_VERSION,
        promptVersion: SUMMARY_DETAILED_PROMPT_VERSION,
        modelUsed: "demo-prebuilt",
        providerUsed: "demo",
        updatedAt: DEMO_UPDATED_AT,
      },
    },
    fast: {
      summary: record.fast,
      meta: {
        cached: true,
        mode: "FAST",
        schemaVersion: SUMMARY_SCHEMA_VERSION,
        promptVersion: SUMMARY_FAST_PROMPT_VERSION,
        modelUsed: "demo-prebuilt",
        providerUsed: "demo",
        updatedAt: DEMO_UPDATED_AT,
      },
    },
  };
}

export function getDemoCheatSheetResponse(
  lectureId: string
): GetCheatSheetResponse | null {
  const sheet = DEMO_CHEAT_SHEETS[lectureId];
  if (!sheet) return null;

  return {
    status: "ready",
    lectureId,
    cheatSheet: sheet,
    meta: {
      cached: true,
      schemaVersion: CHEAT_SHEET_SCHEMA_VERSION,
      promptVersion: CHEAT_SHEET_PROMPT_VERSION,
      modelUsed: "demo-prebuilt",
      providerUsed: "demo",
      cardCount: sheet.cards.length,
      updatedAt: DEMO_UPDATED_AT,
    },
  };
}

// ============================================================================
// 4. DEMO SLIDE CHATBOT (INITIAL + CONTEXT-AWARE REPLY BUILDER)
// ============================================================================

const DEMO_CHAT_STARTERS: Record<
  string,
  { slideNumber: number; content: string; citedSlides: number[] }
> = {
  "demo-cs201-pointers": {
    slideNumber: 6,
    content:
      "I'm synced to **CS201 · Memory & Pointers**! Right now we're looking at [Slide 6], where `int* p = &x` stores `x`'s locker address instead of copying `42`. Highlight any phrase or ask me to explain a diagram, compare Stack vs. Heap ([Slide 14]), or quiz you on dangling pointers ([Slide 21]).",
    citedSlides: [6, 14, 21],
  },
  "demo-cs304-tcp": {
    slideNumber: 4,
    content:
      "I'm synced to **CS304 · TCP Handshake & Load Balancers**! On [Slide 4], both sides synchronize sequence numbers via `SYN → SYN-ACK → ACK` before real payload leaves. Ask me to walk through seq/ack math, check Layer 4 vs. Layer 7 ([Slide 22]), or trace encapsulation ([Slide 12]).",
    citedSlides: [4, 12, 22],
  },
  "demo-math210-gradient": {
    slideNumber: 5,
    content:
      "I'm synced to **MATH210 · Gradient Descent & Loss Landscapes**! On [Slide 5], stepping along $-\\nabla L(\\theta)$ moves downhill opposite the steepest ascent vector. Ask me to verify a step calculation, check the stability bound $\\eta < 2/a$ ([Slide 14]), or explain how Momentum smooths ravines ([Slide 22]).",
    citedSlides: [5, 14, 22],
  },
};

export function getDemoSlideChatInitial(
  lectureId: string
): GetSlideChatResponse | null {
  const detail = getDemoLectureDetail(lectureId);
  const starter = DEMO_CHAT_STARTERS[lectureId];
  if (!detail || !starter) return null;

  const welcomeMessage: SlideChatMessageDto = {
    id: `${lectureId}-welcome-1`,
    role: "assistant",
    content: starter.content,
    activeSlideNumber: starter.slideNumber,
    highlightedText: null,
    citedSlides: starter.citedSlides,
    scope: "slide",
    modelUsed: "demo-prebuilt",
    createdAt: DEMO_UPDATED_AT,
  };

  return {
    lectureId,
    totalSlides: detail.lecture.totalSlides,
    messages: [welcomeMessage],
  };
}

function extractExplicitSlideMentions(
  text: string,
  totalSlides: number
): number[] {
  const found = new Set<number>();
  const regex = /\bslides?\s*(\d{1,3})(?:\s*[-–to]+\s*(\d{1,3}))?/gi;
  for (const match of text.matchAll(regex)) {
    const start = Number(match[1]);
    if (Number.isInteger(start) && start >= 1 && start <= totalSlides) {
      found.add(start);
    }
    if (match[2]) {
      const end = Number(match[2]);
      if (Number.isInteger(end) && end >= 1 && end <= totalSlides) {
        found.add(end);
      }
    }
  }
  return Array.from(found).sort((a, b) => a - b);
}

export function buildDemoSlideChatReply(
  lectureId: string,
  req: SendSlideChatRequest
): SendSlideChatResponse {
  const detail = getDemoLectureDetail(lectureId);
  const summaryState = getDemoSummaryState(lectureId);
  const totalSlides = detail?.lecture.totalSlides ?? 30;

  const activeSlide = Math.max(
    1,
    Math.min(totalSlides, Math.floor(req.activeSlideNumber || 1))
  );
  const scope = req.scope === "lecture" ? "lecture" : "slide";
  const highlight = req.highlightedText?.trim().slice(0, 500) || null;
  const question = req.message.trim();
  const qLower = question.toLowerCase();

  // Locate exact or nearest demo slide & matching summary section
  const slides = detail?.slides ?? [];
  const exactSlide = slides.find((s) => s.slideNumber === activeSlide);
  const nearestSlide =
    exactSlide ??
    slides.reduce<(typeof slides)[number] | undefined>((best, candidate) => {
      if (!best) return candidate;
      return Math.abs(candidate.slideNumber - activeSlide) <
        Math.abs(best.slideNumber - activeSlide)
        ? candidate
        : best;
    }, undefined);

  const sections = summaryState?.detailed?.summary.sections ?? [];
  const activeSection =
    sections.find((sec) => sec.slideNumbers.includes(activeSlide)) ??
    sections.find((sec) => sec.primaryImageSlide === nearestSlide?.slideNumber) ??
    sections[0];

  const neighborSlides = slides
    .filter((s) => s.slideNumber !== activeSlide)
    .sort(
      (a, b) =>
        Math.abs(a.slideNumber - activeSlide) -
        Math.abs(b.slideNumber - activeSlide)
    );
  const nextNeighbor = neighborSlides[0];

  const explicitMentions = extractExplicitSlideMentions(question, totalSlides);
  const citedSet = new Set<number>([activeSlide, ...explicitMentions]);
  if (nearestSlide) citedSet.add(nearestSlide.slideNumber);
  if (nextNeighbor && (scope === "lecture" || /connect|next|prev|compare|vs|differ/i.test(qLower))) {
    citedSet.add(nextNeighbor.slideNumber);
  }

  const lines: string[] = [];

  // 1. Highlight priority
  if (highlight) {
    lines.push(
      `Focusing first on your highlighted phrase **"${highlight}"** on [Slide ${activeSlide}]:`
    );
    if (activeSection) {
      lines.push(
        `In **${activeSection.heading}**, this phrase anchors the core rule: ${activeSection.keyBullets[0] ?? activeSection.simpleExplanation}`
      );
    }
  }

  // 2. Tailored response by question intent
  if (/exam|quiz|test|trap|mistake|trick/i.test(qLower)) {
    lines.push(
      `Here is the highest-yield exam check for [Slide ${activeSlide}]${activeSection ? ` (**${activeSection.heading}**)` : ""}:`
    );
    if (activeSection?.examTip) {
      lines.push(`- **Professor's Favorite Trap:** ${activeSection.examTip}`);
    }
    if (activeSection?.keyBullets[0]) {
      lines.push(`- **Must-Know Rule:** ${activeSection.keyBullets[0]}`);
    }
    if (activeSection?.equationsLatex[0]) {
      lines.push(`- **Key Formula:** $$${activeSection.equationsLatex[0]}$$`);
    }
  } else if (/formula|equation|math|calc|deriv/i.test(qLower)) {
    lines.push(
      `On [Slide ${activeSlide}], the core mathematical relationship is:`
    );
    if (activeSection?.equationsLatex.length) {
      for (const eq of activeSection.equationsLatex.slice(0, 2)) {
        lines.push(`$$${eq}$$`);
      }
    } else if (nearestSlide?.equationsLatex.length) {
      lines.push(`$$${nearestSlide.equationsLatex[0]}$$`);
    }
    if (activeSection?.simpleExplanation) {
      lines.push(activeSection.simpleExplanation);
    }
  } else if (/diagram|visual|arrow|picture|figure|chart/i.test(qLower)) {
    lines.push(
      `Walking through the visual on [Slide ${activeSlide}]:`
    );
    lines.push(
      activeSection?.diagramWalkthrough ||
        nearestSlide?.diagramDescription ||
        "Trace the labeled blocks from left to right to see how each step updates state."
    );
  } else if (
    explicitMentions.length > 0 ||
    /compare|vs|differ|connect|earlier|later/i.test(qLower)
  ) {
    const compareTarget =
      explicitMentions.find((n) => n !== activeSlide) ??
      nextNeighbor?.slideNumber;
    const otherSection =
      sections.find(
        (s) => compareTarget !== undefined && s.slideNumbers.includes(compareTarget)
      ) ?? sections.find((s) => s !== activeSection);

    lines.push(
      `Connecting [Slide ${activeSlide}]${compareTarget ? ` with [Slide ${compareTarget}]` : ""}:`
    );
    if (activeSection) {
      lines.push(
        `- **[Slide ${activeSlide}] (${activeSection.heading}):** ${activeSection.keyBullets[0] ?? activeSection.simpleExplanation}`
      );
    }
    if (otherSection) {
      const refNum = compareTarget ?? otherSection.primaryImageSlide;
      citedSet.add(refNum);
      lines.push(
        `- **[Slide ${refNum}] (${otherSection.heading}):** ${otherSection.keyBullets[0] ?? otherSection.simpleExplanation}`
      );
    }
  } else {
    lines.push(
      `On [Slide ${activeSlide}]${activeSection ? ` (**${activeSection.heading}**)` : ""}:`
    );
    if (activeSection) {
      lines.push(activeSection.simpleExplanation);
      if (activeSection.keyBullets.length > 0) {
        lines.push(
          activeSection.keyBullets
            .slice(0, 2)
            .map((b) => `- ${b}`)
            .join("\n")
        );
      }
      if (activeSection.equationsLatex[0]) {
        lines.push(`$$${activeSection.equationsLatex[0]}$$`);
      }
    } else if (nearestSlide) {
      lines.push(nearestSlide.rawText);
    }
    if (nextNeighbor) {
      citedSet.add(nextNeighbor.slideNumber);
      lines.push(
        `This builds straight into [Slide ${nextNeighbor.slideNumber}], which extends the concept to the next step of the lecture.`
      );
    }
  }

  const citedSlides = Array.from(citedSet)
    .filter((n) => Number.isInteger(n) && n >= 1 && n <= totalSlides)
    .sort((a, b) => a - b);

  const followUps: string[] = [
    `What exam trap should I watch out for on Slide ${activeSlide}?`,
    `Walk me through the diagram on Slide ${activeSlide} step by step.`,
    nextNeighbor
      ? `How does Slide ${activeSlide} connect to Slide ${nextNeighbor.slideNumber}?`
      : `Give me a quick 1-question check on Slide ${activeSlide}.`,
  ];

  const now = Date.now();
  const userMessage: SlideChatMessageDto = {
    id: `demo-user-${now}`,
    role: "user",
    content: question,
    activeSlideNumber: activeSlide,
    highlightedText: highlight,
    citedSlides: [],
    scope,
    modelUsed: null,
    createdAt: new Date(now).toISOString(),
  };

  const assistantMessage: SlideChatMessageDto = {
    id: `demo-assistant-${now + 1}`,
    role: "assistant",
    content: lines.join("\n\n"),
    activeSlideNumber: activeSlide,
    highlightedText: highlight,
    citedSlides,
    scope,
    modelUsed: "demo-prebuilt",
    createdAt: new Date(now + 1).toISOString(),
  };

  return {
    userMessage,
    assistantMessage,
    suggestedFollowUps: followUps,
  };
}
