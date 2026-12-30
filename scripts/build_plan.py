#!/usr/bin/env python3
"""
Deterministically builds plan_45d_p1_desc.json aligned to syllabus_p1_desc.md.
Mirrors the schema conventions of Paper 2's plan_45d.txt (metadata + days[0..44]).
Start date: 2026-12-28 (Monday) -> End date: 2027-02-10 (Wednesday) = 45 days.
"""
import datetime as dt
import json
from pathlib import Path

START_DATE = dt.date(2026, 12, 28)  # Monday

# (ref, topic, subtopics, difficulty)
QUANT_PLAN = [
    ("QA-U1.1", "Simplification & BODMAS", ["VBODMAS order", "Squares/Cubes & Surds", "Mixed fractions"], "beginner"),
    ("QA-U1.2", "Approximation & Rounding", ["Smart rounding rules", "Unit digit & estimation", "Decimal shortcuts"], "beginner"),
    ("QA-U1.3", "Percentage-to-Fraction Speed Math", ["1/2 to 1/20 table", "Base shifting", "Split-and-add mental calc"], "beginner"),
    ("QA-U1.4", "Number Properties, Divisibility & LCM/HCF", ["Divisibility 3/7/9/11", "Remainder tricks", "LCM/HCF word traps"], "beginner"),
    ("QA-U2.1", "Missing Number Series", ["Difference/Double-diff", "Multiplication ± k", "Alternating & Prime patterns"], "beginner"),
    ("QA-U2.2", "Wrong Number Series", ["Pattern anchor detection", "Square/Cube deviations", "Decimal series"], "intermediate"),
    ("QA-U2.3", "Quadratic Equations (Sign Method)", ["Factor sign table", "Coefficient scaling", "No-relation traps"], "beginner"),
    ("QA-U2.4", "Linear Equations & Q1 vs Q2 Comparison", ["2-variable elimination", "Roots comparison", "Arithmetic Q1/Q2"], "intermediate"),
    ("QA-U3.1", "Percentages & Successive Changes", ["a + b + ab/100", "Population & depreciation", "Election/Pass-fail"], "beginner"),
    ("QA-U3.2", "Ratio, Proportion & Partnership", ["Merging ratios", "Income–Expenditure–Savings", "Capital × Time profit"], "beginner"),
    ("QA-U3.3", "Profit, Loss, Discount & Marked Price", ["CP–MP–SP link", "Dishonest shopkeeper", "Successive discounts"], "intermediate"),
    ("QA-U3.4", "Simple Interest Fundamentals", ["Installments & principal-rate", "Time doubling tricks", "Combined rates"], "beginner"),
    ("QA-U3.4", "Compound Interest & CI–SI Difference", ["Tree & ratio method", "2-yr / 3-yr CI-SI formula", "Half-yearly compounding"], "intermediate"),
    ("QA-U3.5", "Averages & Weighted Averages", ["Deviation method", "Replacement & inclusion", "Consecutive numbers"], "beginner"),
    ("QA-U3.5", "Problems on Ages", ["Ratio timeline gaps", "Family average age shifts", "Multi-condition equations"], "beginner"),
    ("QA-U3.6", "Mixtures & Alligations", ["Cross-ratio alligation", "Repeated replacement formula", "Two-vessel mixing"], "intermediate"),
    ("QA-U4.1", "Time & Work (LCM Unit Method)", ["Efficiency ratios", "Leaving/joining mid-way", "Work & wages"], "intermediate"),
    ("QA-U4.1", "Alternate Days & Group Efficiency", ["Men-Women-Children MDH", "Chain rule", "Negative efficiency"], "intermediate"),
    ("QA-U4.2", "Pipes & Cisterns", ["Inlet/outlet LCM", "Leakage rate deduction", "Cyclic valve opening"], "intermediate"),
    ("QA-U4.3", "Time, Speed & Distance Core", ["Proportionality (D=ST)", "Average speed traps", "Stoppage & early/late"], "intermediate"),
    ("QA-U4.3", "Relative Speed & Races", ["Chasing & meeting", "Head start / beat by x m", "Circular track meets"], "advanced"),
    ("QA-U4.4", "Problems on Trains", ["Crossing pole vs platform", "Opposite/same direction", "Length extraction"], "intermediate"),
    ("QA-U4.4", "Boats & Streams", ["u+v / u-v pairs", "Upstream-downstream ratio", "Round-trip total time"], "intermediate"),
    ("QA-U5.1", "Tabular Data Interpretation — I", ["Percentage share & growth", "Row/column ratios", "Fast averaging"], "intermediate"),
    ("QA-U5.1", "Tabular DI — Missing Data", ["Deducing blanks from totals", "Multi-year CAGR/change", "Conditional sums"], "advanced"),
    ("QA-U5.2", "Bar Graph DI", ["Clustered & stacked bars", "Difference vs % more", "Year-on-year spikes"], "intermediate"),
    ("QA-U5.2", "Line Graph DI", ["Slope & percentage growth", "Two-series crossover", "Income–Profit line"], "intermediate"),
    ("QA-U5.3", "Pie Chart DI (Single & Dual)", ["Degrees ↔ % conversion", "Total-scaling traps", "Ratio across pies"], "intermediate"),
    ("QA-U5.3", "Mixed Graph DI (Pie + Table / Bar + Line)", ["Cross-referencing datasets", "Ratio-split subtotals", "Weighted shares"], "advanced"),
    ("QA-U5.4", "Caselet DI — Arithmetic Story Sets", ["Translating text to matrix", "Profit/CI embedded sets", "Time-saving tables"], "advanced"),
    ("QA-U5.4", "Caselet DI — Venn Diagram Sets", ["2-set & 3-set overlap", "'Only A' vs 'At least 2'", "Percentage constraints"], "advanced"),
    ("QA-U5.5", "Data Sufficiency — 2 Statements", ["Answerability without solving", "Unique value vs yes/no", "Redundant statement traps"], "advanced"),
    ("QA-U5.5", "Data Sufficiency — 3 Statements", ["Combining minimal pairs", "Either-or elimination", "Arithmetic DS drills"], "advanced"),
    ("QA-U6.1", "Permutation & Combination", ["Fundamental counting", "Arrangements with restrictions", "Selections & committees"], "intermediate"),
    ("QA-U6.2", "Probability", ["Cards, dice & coins", "Ball-draw without replacement", "At least one (1 − complement)"], "intermediate"),
    ("QA-U6.3", "Mensuration 2D", ["Area & perimeter ratios", "Circle/sector/pathway", "Wire re-bending invariants"], "intermediate"),
    ("QA-U6.3", "Mensuration 3D", ["Cube/cuboid/cylinder/cone/sphere", "Melting & recasting", "Painted faces & hollow"], "advanced"),
    ("QA-U5.1", "SEBI Special: Financial Market DI", ["Market-cap/NAV/AUM tables", "Bond yield/coupon math", "Basis points (bps) drills"], "advanced"),
    ("QA-U3.3", "Commercial Arithmetic Mixed Drill", ["PL + SI/CI + Mixture combos", "Multi-statement word problems", "Trap-option elimination"], "advanced"),
    ("QA-U1.1", "Revision Mock I — Speed & Series", ["Timed 15Q Speed + Series + Quad", "Sub-35s per Q pacing", "Error log cleanup"], "revision"),
    ("QA-U3.1", "Revision Mock II — Arithmetic Sprint", ["All U3 & U4 high-weight patterns", "Shortcut stress-test", "Skip/attempt triage"], "revision"),
    ("QA-U5.1", "Revision Mock III — DI & Caselet Sprint", ["Mixed Table/Pie/Caselet sets", "Mental approximation under pressure", "Zero silly errors"], "revision"),
    ("QA-U6.1", "Revision Mock IV — Modern Math & DS", ["P&C + Probability + 2D/3D + DS", "Formula lock-in", "Q1 vs Q2 speed check"], "revision"),
    ("QA-U5.5", "Full Phase I Paper 1 Quant Simulation — I", ["Balanced 15Q exam-exact mix", "Target 12+/15 in 15 min", "Weak-area patch"], "revision"),
    ("QA-U5.5", "Final Quant Lock-In & Calm Drill", ["High-probability PYQ templates", "Fraction/Square/Cube recall", "Zero burnout confidence run"], "revision"),
]

REASONING_PLAN = [
    ("RE-U1.1", "Direct Inequalities", ["Open/closed gate method", "Priority order (> ≥ =)", "Either–or rules"], "beginner"),
    ("RE-U1.1", "Coded Inequalities", ["Symbol-box grid", "Multi-statement chaining", "Not-equal edge cases"], "intermediate"),
    ("RE-U1.2", "Syllogisms — Core Venn Rules", ["All / Some / No / Some-not", "Definite conclusions", "Negative-positive limits"], "beginner"),
    ("RE-U1.2", "Syllogisms — 'Only a few' & 'Only'", ["Exact two-part meaning", "Possibility validity", "Complementary either–or"], "intermediate"),
    ("RE-U1.3", "Reverse Syllogism & Coded Syllogism", ["Conclusion→Statement match", "Eliminating contradiction", "3-statement fast checks"], "advanced"),
    ("RE-U2.1", "Alphanumeric-Symbol Series", ["Left/right position shift", "Immediate neighbor filters", "Skipping & counting tricks"], "beginner"),
    ("RE-U2.2", "Chinese / Substitution Coding", ["Common-word elimination", "Unique code capture", "May-be/possible codes"], "beginner"),
    ("RE-U2.3", "Letter-Shift & Number-Logic Coding", ["EJOTY & reverse pairs", "Vowel/consonant rules", "New-pattern matrix coding"], "intermediate"),
    ("RE-U2.4", "Order, Ranking & Meaningful Words", ["Left+Right−1 & overlap", "Between-persons formula", "Alphabetical pair counts"], "beginner"),
    ("RE-U3.1", "Blood Relations — Family Tree", ["Generation & gender notation", "Pointing-to problems", "Ambiguous gender traps"], "beginner"),
    ("RE-U3.1", "Coded Blood Relations", ["Backward-scanning trick", "Generation-gap elimination", "Expression solving"], "intermediate"),
    ("RE-U3.2", "Direction & Distance", ["NESW cancellation trick", "Pythagorean shortest path", "Sunrise/sunset shadow rules"], "beginner"),
    ("RE-U4.1", "Linear Seating — Single Row (North)", ["Definite anchor first", "2-case parallel sketch", "Extreme-end constraints"], "beginner"),
    ("RE-U4.1", "Linear Seating — Mixed Facing (N/S)", ["Opposite vs same direction", "Uncertain number of persons", "Left/right flip hygiene"], "intermediate"),
    ("RE-U4.2", "Parallel Double Row Seating", ["Facing each other clues", "Diagonal opposite traps", "Row-swap chaining"], "intermediate"),
    ("RE-U4.3", "Circular Seating — Facing Inside", ["Clockwise/anticlockwise map", "2nd/3rd left fast jump", "Immediate neighbor blocks"], "beginner"),
    ("RE-U4.3", "Circular Seating — Mixed In/Out", ["Arrow-coded diagrams", "Vacant seat edge cases", "Eliminating dead cases fast"], "advanced"),
    ("RE-U4.4", "Square & Rectangular Table", ["Corner vs middle rules", "Facing center/outside mix", "Cross-seat counts"], "intermediate"),
    ("RE-U5.1", "Floor Puzzle (Single Stack)", ["Bottom-to-top numbering", "Gap = n−1 rule", "Fixed vs relative clues"], "intermediate"),
    ("RE-U5.1", "Floor + Flat Hybrid Puzzle", ["Grid (Floor × Flat A/B)", "North-east/south-west flats", "Simultaneous elimination"], "advanced"),
    ("RE-U5.2", "Box & Stack Puzzles", ["Relative anchor chains", "Top/bottom cap counts", "Color/item pairing"], "intermediate"),
    ("RE-U5.3", "Day & Month Scheduling Puzzles", ["30/31-day anchor flags", "Two-dates per month grid", "Gap between events"], "intermediate"),
    ("RE-U5.3", "Year / Age Base-Year Puzzles", ["Base-year subtraction first", "Descending age order", "Exact-gap matching"], "intermediate"),
    ("RE-U5.4", "Comparison & Ranking Puzzles", ["Height/weight/marks chains", "Second-highest/lowest locks", "Unknown value bounds"], "intermediate"),
    ("RE-U5.4", "Category / Department / Variable Puzzles", ["Matrix column headers", "Min-max per group rule", "Negative clue elimination"], "advanced"),
    ("RE-U5.4", "Hybrid Seating + Variable (Blood/City)", ["Linking family tree to table", "Dual-layer clue triage", "When to skip in exam"], "advanced"),
    ("RE-U6.1", "Machine Input-Output — Word/Number Shifting", ["Step-by-step pattern diff", "Auto-arrangement skips", "Reverse-step impossibility"], "intermediate"),
    ("RE-U6.1", "Machine Input-Output — Arithmetic/New Pattern", ["Digit-sum/box operations", "Odd/even step splits", "Final-step shortcuts"], "advanced"),
    ("RE-U6.2", "Reasoning Data Sufficiency — 2 Statements", ["Seating/BR/Order DS", "Unique position test", "Avoiding over-solving"], "intermediate"),
    ("RE-U6.2", "Reasoning Data Sufficiency — 3 Statements", ["Minimal pair elimination", "Redundancy traps", "Possibility checks"], "advanced"),
    ("RE-U6.3", "Critical Reasoning — Statement & Assumption", ["Implicit vs explicit test", "Negation test", "Avoiding extreme words"], "intermediate"),
    ("RE-U6.3", "Critical Reasoning — Inference & Conclusion", ["100% text-grounded filter", "Outside-knowledge trap", "Regulatory memo stems"], "advanced"),
    ("RE-U6.4", "Course of Action & Cause–Effect", ["Practicality & authority check", "Immediate vs long-term fix", "Common-cause trap"], "intermediate"),
    ("RE-U4.1", "Uncertain Linear & Circular Puzzles", ["Exact headcount closure", "Boundary overlaps", "Counting from known ends"], "advanced"),
    ("RE-U5.1", "Dual-Variable Floor & Box Marathon", ["Speed table layout", "Case pruning in 20 sec", "3-clue verification"], "advanced"),
    ("RE-U1.2", "Tricky Syllogism + Coded Inequality Combo", ["Negation & only-a-few traps", "Speed accuracy drill", "Zero silly flips"], "advanced"),
    ("RE-U6.3", "Strengthening & Weakening Arguments", ["Economic/SEBI scenario stems", "Fact vs opinion split", "Hidden premise attack"], "advanced"),
    ("RE-U2.3", "New-Pattern Coding + Alphanumeric Traps", ["Multi-rule conditional coding", "Step-based series", "Time-box mastery"], "advanced"),
    ("RE-U5.4", "High-Yield SEBI Puzzle Triage Drill", ["Choosing 2 fastest puzzles first", "4-min cap per 5Q set", "Accuracy ≥ 90%"], "advanced"),
    ("RE-U1.1", "Revision Mock I — Misc Speed Boosters", ["Inequality, Syllogism, Coding, BR, Dir", "Sub-30s target per Q", "Error audit"], "revision"),
    ("RE-U4.1", "Revision Mock II — Seating Marathon", ["Linear, Parallel, Circular, Square", "Clean rough-sheet layout", "Zero direction slips"], "revision"),
    ("RE-U5.1", "Revision Mock III — Puzzle Sprint", ["Floor-Flat, Box, Month-Date, Year", "Fastest-clue entry", "Skip-discipline"], "revision"),
    ("RE-U6.1", "Revision Mock IV — Input-Output, DS & CR", ["Advanced Phase I discriminators", "Negation/inference polish", "Elimination speed"], "revision"),
    ("RE-U5.4", "Full Phase I Paper 1 Reasoning Sim — I", ["Balanced 15Q exam-exact mix", "Target 13+/15 in 15 min", "Final trap check"], "revision"),
    ("RE-U6.3", "Final Reasoning Lock-In & Calm Drill", ["Confidence set + rule flashcards", "Rough-sheet strategy", "Exam-day readiness"], "revision"),
]

GA_PLAN = [
    ("GA-U1", "SEBI 216th Board Meeting (Dec 22, 2026) & 64th RBI MPC (Dec 2026)", "Fresh + Core Dec 2026 Anchor: Repo 6.00%, SME IPO ₹1 lakh, AIF 75%, FPI ADF scrapped, SEBI Grade A 2026 Advance Intimation (184 vacancies)"),
    ("GA-U2", "RBI Monetary Policy Instruments & Oct–Dec 2026 Tightening Cycle", "Backlog (Oct–Nov 2026): Why Repo rose +75 bps, SDF/MSF/CRR/SLR corridor, CPI hitting 6.09% (Oct) & 6.17% (Nov)"),
    ("GA-U4", "CPI (2024=100) & WPI (2022–23) Base Year Revisions + Output PPI", "Annual Anchor (Feb & Jun 2026): CPI 2024=100 uses HCES 2023–24 weights & 12 COICOP divisions (MoSPI); WPI 2022–23 expanded items 697→957 & launched Output PPI alongside WPI (DPIIT/OEA)"),
    ("GA-U4", "Union Budget 2026–27 & FRBM Debt-to-GDP Glide Path", "Annual Anchor (Feb 2026): Fiscal deficit 4.3% GDP (₹16.96L cr), Debt 55.6% → 50%±1% by Mar 2031"),
    ("GA-U4", "16th Finance Commission (2026–31) — Dr. Arvind Panagariya", "Annual Anchor (Feb 2026): 41% vertical share, new GDP contribution 10% horizontal weight, grants overhaul"),
    ("GA-U1", "SEBI MF Regulations 2026 & Master Circular + Secondary Market Reforms", "Annual Anchor (Mar–Apr 2026): T+1 vs optional T+0, ASBA secondary market, PaRRVA framework"),
    ("GA-U8", "Static Finance: SEBI, RBI, IRDAI, PFRDA, IBBI & IFSCA Foundations", "Static Anchor: Est. years, Acts, HQ, current chairpersons (verified Dec 21, 2026 FSDC Sub-Committee)"),
    ("GA-U1", "SEBI Circulars — Aug 2026 Backlog", "Backlog (Aug 2026): Capital market compliance timelines, investor protection & exchange norms"),
    ("GA-U2", "RBI Banking Updates & Digital Payments — Aug 2026", "Backlog (Aug 2026): UPI limits, CBDC pilots, PCA/NBFC rules & banking liquidity tools"),
    ("GA-U5", "Major Govt Schemes & Cabinet Approvals — Aug 2026", "Backlog (Aug 2026): Ministries, outlays, target groups & PM flagship milestones"),
    ("GA-U6", "Reports, Indices & Rankings — Aug 2026", "Backlog (Aug 2026): Publisher, India's rank, global topper & key takeaways"),
    ("GA-U7", "Appointments, Awards & Summits — Aug 2026", "Backlog (Aug 2026): Key institutional appointments, awards & bilateral MoUs"),
    ("GA-U1", "SEBI Circulars & Consultation Papers — Sep 2026", "Backlog (Sep 2026): Master circulars (Sep 28, 2026), LODR/ICDR updates & fund governance"),
    ("GA-U2", "RBI Monetary, Credit & Forex Updates — Sep 2026", "Backlog (Sep 2026): Forex reserves milestones, Basel III, priority sector & bank norms"),
    ("GA-U6", "NITI Aayog India Electric Mobility Index (IEMI) & Sep 2026 Reports", "Backlog (Sep 2026): Sep 2026 NITI Aayog report + global macro forecasts"),
    ("GA-U5", "Govt Schemes, Taxation & Income-tax Act 2025 Rollout Recap", "Annual + Backlog: Unified 'Tax Year', Income-tax Rules 2026 & welfare schemes"),
    ("GA-U7", "International Summits, MoUs & Defence/Space — Sep 2026", "Backlog (Sep 2026): G20/UNGA/bilateral trade deals & key launches"),
    ("GA-U1", "SEBI Oct 2026: Closing Auction Session & Derivatives Settlement", "Backlog (Oct 2026): Oct 15, 2026 CAS/market timings/derivatives circular + 51 SME proposals"),
    ("GA-U2", "RBI Oct 2026 MPC & Inflation Breach Story", "Backlog (Oct 2026): Start of tightening (+25 bps), food inflation surge & El Niño risks"),
    ("GA-U3", "IRDAI, PFRDA (NPS/UPS) & IBBI Updates — Aug–Oct 2026", "Backlog (Q2–Q3 FY27): Insurance reforms, pension portability & IBC updates"),
    ("GA-U4", "Macro Indicators: GST, FDI, IIP, Core Sector & Trade Deficit (Q2–Q3 FY27)", "Backlog (Aug–Oct 2026): Trend directions, record highs & export-import drivers"),
    ("GA-U6", "Reports, Indices & Rankings — Oct 2026", "Backlog (Oct 2026): IMF WEO / World Bank / Global rankings & India's GDP projections"),
    ("GA-U7", "Nobel Prizes 2026 (esp. Economics!) & Major Oct 2026 Awards", "Backlog (Oct 2026): Economic Sciences laureates, themes & key global awards"),
    ("GA-U1", "SEBI Nov 2026: KYC for PROI, Settlement Regs & IOSCO Roundtable", "Backlog (Nov 2026): Nov 4 KYC, Nov 6 Settlement Regs 2026, Nov 19 IOSCO APRC Mumbai"),
    ("GA-U2", "RBI Nov 2026 Governor's Briefings & Financial Markets", "Backlog (Nov 2026): Nov 23 PDAI seminar, bank MD/CEO meet & liquidity actions"),
    ("GA-U3", "IFSCA (GIFT City), NABARD, SIDBI, NHB & EXIM Bank Updates", "Backlog (Sep–Nov 2026): Development bank schemes, refinancing & GIFT City milestones"),
    ("GA-U5", "Govt Schemes & Labour/Skilling Updates — Oct–Nov 2026", "Backlog (Oct–Nov 2026): PMKVY, PM Vishwakarma, PM-KISAN, PMAY & Digital India milestones"),
    ("GA-U7", "Major Summits (COP/BRICS/ASEAN/G20) & Nov 2026 Appointments", "Backlog (Nov 2026): Climate finance pledges, host cities & new chiefs"),
    ("GA-U1", "SEBI Dec 2026 Deep-Dive: Merchant Bankers, Clearing Corps & Warnings", "Backlog (Dec 2026): Dec 9 Merchant Banker timeline, fractional real estate caution, UPSI PAN freeze proposal"),
    ("GA-U2", "RBI Dec 2026 Bulletin, 34th FSDC Sub-Committee & MSME Outreach", "Backlog (Dec 2026): Dec 17 MSME interaction, Dec 21 FSDC risks, Dec 24 RBI Bulletin"),
    ("GA-U4", "Global Central Banks & Geopolitical Markets (Late 2026)", "Fresh + Backlog: US Fed/ECB/BoJ rate moves, crude oil, rupee & gold trends"),
    ("GA-U5", "Year-End Review 2026: Top Finance & Corporate Affairs Milestones", "Backlog (Dec 2026): PIB Year-End summaries for MoF, MCA, Commerce & MeitY"),
    ("GA-U1", "Fresh Jan 2027 Tracker + Jan 29 Detailed Notification Watch", "Live Fresh Track: Track live Jan 2027 SEBI/RBI circulars + notification milestones"),
    ("GA-U4", "Pre-Budget Briefing: Fiscal Terms, Deficits & Capital Expenditure", "Static + Fresh: Revenue vs Fiscal vs Primary deficit, Debt-to-GDP, disinvestment"),
    ("GA-U4", "Economic Survey 2026–27 Preview / Live Key Takeaways", "Live Fresh Track (Late Jan 2027): Growth themes, inflation, jobs, AI & capital markets"),
    ("GA-U4", "Union Budget 2027–28 Special Story Capsule (Feb 1 Watch!)", "Live Fresh Track: Flagship allocations, tax changes, capex, deficit target & SEBI/market proposals"),
    ("GA-U2", "Feb 2027 RBI MPC Policy Watch & Rate Comparison", "Live Fresh Track: Compare Dec 2026 vs Feb 2027 Repo/SDF/MSF/CRR/GDP/CPI forecasts"),
    ("GA-U6", "Consolidated Indices & Rankings Mega-Story (Aug 2026–Jan 2027)", "Revision Story: Cluster 10+ top ranks into one memorable Hinglish journey"),
    ("GA-U5", "Consolidated Schemes Mega-Story (Ministries + Outlays + Years)", "Revision Story: Group all finance/welfare/MSME/skilling schemes by theme"),
    ("GA-U1", "Mega Revision I: Every SEBI Decision (Mar 2026–Feb 2027)", "Revision Story: Timeline story connecting MF Regs → CAS → KYC → 216th Board"),
    ("GA-U2", "Mega Revision II: RBI, Inflation, Base Years & 16th FC", "Revision Story: One connected story of India's macro architecture in 2026–27"),
    ("GA-U3", "Mega Revision III: Other Regulators, Banks & International Bodies", "Revision Story: IRDAI/PFRDA/IBBI/IFSCA/NABARD/SIDBI/IMF/WB/IOSCO"),
    ("GA-U7", "Mega Revision IV: Appointments, Nobel/Awards, Summits & Days", "Revision Story: High-yield names, host countries & themes"),
    ("GA-U8", "Static Finance Rapid Fire + Full 10Q GA Simulation", "Revision Drill: Acts, HQs, committees, capital-market acronyms"),
    ("GA-U1", "Final GA Master Recall: Top 30 Ultra-Probable Facts", "Final Lock-In: Calm Hinglish wrap-up story + final fresh news check"),
]

# Descriptive English: Mon/Wed/Fri = Essay, Tue/Thu = Précis, Sat/Sun = RC
ESSAY_PROMPTS = [
    ("Day-1 Foundation: 3-Part Structure (Intro-Body-Conclusion)", "Financial Literacy: The Foundation of Safe Capital Market Participation in India", 250),
    ("Thesis & Topic Sentences", "Is India's Retail Investor Boom Sustainable Without Stronger Risk Awareness?", 250),
    ("Using Data & Balanced Counterarguments", "Artificial Intelligence in Financial Services: Opportunity vs Systemic Risk", 250),
    ("Connecting Policy to Ground Reality", "Rising Interest Rates and Inflation Control: Balancing Growth with Price Stability", 250),
    ("Crisp Transitions Between Paragraphs", "SME IPO Reforms: Democratising Capital vs Protecting Small Investors", 250),
    ("Avoiding Repetition & Filler Words", "Green Finance and ESG Disclosures: India's Path to Net-Zero by 2070", 250),
    ("Formal Regulatory Tone Polish", "Corporate Governance Failures: Why Ethics Must Outweigh Short-Term Profits", 250),
    ("Strong Opening Hooks", "Digital Public Infrastructure (UPI, ONDC, Account Aggregator) as India's Growth Engine", 250),
    ("Writing Actionable Conclusions", "Cybersecurity and Deepfakes: New Frontiers in Investor Protection", 250),
    ("Economic Cause–Effect Logic", "Women's Workforce Participation: Unlocking India's Demographic Dividend", 250),
    ("Comparative Framing (Global vs India)", "De-dollarisation and the Internationalisation of the Indian Rupee", 250),
    ("Precision Under 25-Minute Pressure", "Union Budget Discipline: Why Fiscal Consolidation Matters for Sovereign Credit", 250),
    ("Multi-Stakeholder Analysis", "Social Media Finfluencers: Innovation in Awareness or Threat to Market Integrity?", 250),
    ("Sharp Sub-Arguments & Evidence", "Climate Shocks and Agricultural Inflation: Policy Imperatives Beyond Monetary Tightening", 250),
    ("Exam-Ready Polish (Active Voice)", "Role of Regulators like SEBI and RBI in Building Global Trust in Indian Markets", 250),
    ("Full Timed Simulation #1 (25 min)", "India's MSME Credit Gap: Can Fintech and Capital Markets Bridge It?", 250),
    ("Full Timed Simulation #2 (25 min)", "Geopolitical Volatility and Supply Chain Resilience: Lessons for India", 250),
    ("Full Timed Simulation #3 (25 min)", "Financial Inclusion Beyond Bank Accounts: Moving from Access to Actual Wealth Creation", 250),
    ("Full Timed Simulation #4 (25 min)", "Data Privacy vs Innovation: Striking the Right Balance in a Digital Economy", 250),
    ("Final Confidence Essay (22 min)", "Viksit Bharat @2047: The Role of Deep, Transparent Capital Markets", 250),
]

PRECIS_PROMPTS = [
    ("Day-1 Foundation: Identifying Central Idea & 1/3rd Rule", "SEBI's Mandate: Balancing Market Development with Retail Investor Protection", 330),
    ("Cutting Examples & Redundancies", "Why Household Savings Are Shifting from Physical Assets to Equities", 340),
    ("Replacing Clauses with Crisp Phrases", "The Transmission Lag of Monetary Policy Rate Hikes in Emerging Economies", 330),
    ("Crafting a Sharp 4–6 Word Title", "Independent Directors and Audit Committees as Corporate Gatekeepers", 360),
    ("Zero Copy-Paste Paraphrasing", "Digital Lending Growth and the Risk of Unregulated App-Based Credit", 350),
    ("Maintaining Neutral Third-Person Tone", "India's Transition to Green Bonds and Sovereign Sustainability Financing", 340),
    ("Handling Statistics Without Losing Core Idea", "Why India Revised Its CPI and WPI Base Years in 2026", 360),
    ("Compressing Multi-Paragraph Editorials", "Algorithmic Trading: Liquidity Gains Versus Flash-Crash Vulnerabilities", 360),
    ("Tight Grammar & Connector Flow", "Pension Adequacy in an Ageing India: Role of NPS and Long-Term Investing", 350),
    ("Timed Drill #1 (15 min)", "Fintech Partnerships with Legacy Banks: Collaboration Replacing Disruption", 350),
    ("Timed Drill #2 (15 min)", "Global Trade Fragmentation and Friend-Shoring Risks for Developing Nations", 340),
    ("Timed Drill #3 (15 min)", "Strengthening Municipal Bond Markets to Finance Urban Infrastructure", 350),
    ("Final Exam-Exact Précis (14 min)", "Regulatory Sandboxes: Testing Financial Innovation Without Compromising Stability", 350),
]

RC_PROMPTS = [
    ("Foundation: Answering in Sentence 1 + Paraphrasing", "Evolution of Retail Participation and T+1/T+0 Settlement in India", 5),
    ("Avoiding Direct Lift from Passage", "Inflation Expectations, Food Prices and Central Bank Credibility", 5),
    ("Inference Questions vs Fact Questions", "Corporate Debt Markets: Why Indian Firms Still Over-Rely on Bank Credit", 5),
    ("Tone & Attitude Recognition", "AI Governance and Algorithmic Bias in Credit Underwriting", 5),
    ("Concise 35–50 Word Precision", "Carbon Border Taxes and Export Competitiveness for Developing Economies", 5),
    ("Synthesizing Across Paragraphs", "Evolution of Mutual Funds and Passive Index Investing in India", 5),
    ("Vocabulary-in-Context Explanations", "Financial Literacy Gaps Among First-Time Investors in Tier-2/3 Cities", 5),
    ("Evaluating Counter-Views in Text", "NBFC Regulation: Scale-Based Frameworks After Past Liquidity Crises", 5),
    ("Timed Drill #1 (20 min)", "Sovereign Wealth & Pension Capital in Infrastructure Financing", 5),
    ("Timed Drill #2 (20 min)", "Shadow Banking Risks in a High-Interest-Rate Global Environment", 5),
    ("Timed Drill #3 (20 min)", "CBDC (e-Rupee) vs UPI: Complementary Tools or Redundant Overlap?", 5),
    ("Final Exam-Exact RC (18 min)", "Geoeconomics, Energy Transition and India's Strategic Resilience", 5),
]

def get_stage(day: int) -> tuple[str, str]:
    if day <= 12:
        return "Foundation", "Core Building Blocks & Daily Habits"
    elif day <= 28:
        return "Core Mastery", "High-Weight Exam Patterns & Backlog Sweep"
    elif day <= 39:
        return "Advanced & Regulatory Depth", "Multi-Step Traps, DI, Puzzles & Live Budget/MPC"
    return "Integrated Revision & Exam Drills", "Full Simulations & High-Yield Lock-In"

def main():
    days = []
    e_idx = p_idx = r_idx = 0

    for i in range(45):
        day_num = i + 1
        date = START_DATE + dt.timedelta(days=i)
        weekday = date.strftime("%A")
        wd = date.weekday()  # 0=Mon, 1=Tue, 2=Wed, 3=Thu, 4=Fri, 5=Sat, 6=Sun

        stage, stage_desc = get_stage(day_num)
        q_ref, q_topic, q_subs, q_diff = QUANT_PLAN[i]
        r_ref, r_topic, r_subs, r_diff = REASONING_PLAN[i]
        ga_ref, ga_topic, ga_backlog_note = GA_PLAN[i]

        # Cumulative split: Day 1 = 15 new / 0 rev; Day 2-39 = 9 new / 6 rev; Day 40-45 = 0 new / 15 mixed rev
        if day_num == 1:
            q_new, q_rev = 15, 0
            r_new, r_rev = 15, 0
            ga_new, ga_rev = 10, 0
        elif day_num >= 40:
            q_new, q_rev = 0, 15
            r_new, r_rev = 0, 15
            ga_new, ga_rev = 4, 6
        else:
            q_new, q_rev = 9, 6
            r_new, r_rev = 9, 6
            ga_new, ga_rev = 6, 4

        # Descriptive English 3-2-2 schedule
        if wd in (0, 2, 4):  # Mon, Wed, Fri
            focus, title, target_words = ESSAY_PROMPTS[e_idx % len(ESSAY_PROMPTS)]
            e_idx += 1
            desc_task = {
                "task_type": "essay",
                "syllabus_ref": "DE-E",
                "marks": 30,
                "time_minutes": 25,
                "word_limit": {"min": 220, "max": 280, "target": target_words},
                "coaching_focus": focus,
                "title": title,
            }
        elif wd in (1, 3):  # Tue, Thu
            focus, title, passage_words = PRECIS_PROMPTS[p_idx % len(PRECIS_PROMPTS)]
            p_idx += 1
            desc_task = {
                "task_type": "precis",
                "syllabus_ref": "DE-P",
                "marks": 30,
                "time_minutes": 15,
                "passage_approx_words": passage_words,
                "word_limit": {"min": round(passage_words / 3) - 12, "max": round(passage_words / 3) + 12, "target": round(passage_words / 3)},
                "coaching_focus": focus,
                "title": title,
                "title_required": True,
            }
        else:  # Sat, Sun
            focus, title, num_qs = RC_PROMPTS[r_idx % len(RC_PROMPTS)]
            r_idx += 1
            desc_task = {
                "task_type": "rc",
                "syllabus_ref": "DE-R",
                "marks": 40,
                "time_minutes": 20,
                "num_questions": num_qs,
                "word_limit": {"min": 150, "max": 300, "target": 225, "per_question": "30-55 words"},
                "coaching_focus": focus,
                "title": title,
            }

        days.append({
            "day": day_num,
            "date": date.isoformat(),
            "weekday": weekday,
            "stage": stage,
            "theme": f"{q_topic.split('—')[0].strip()} · {r_topic.split('—')[0].strip()} · {ga_topic.split('—')[0].split('(')[0].strip()}",
            "stage_focus": stage_desc,
            "estimated_minutes": 125,
            "modules": {
                "ga": {
                    "syllabus_ref": ga_ref,
                    "backlog_topic": ga_topic,
                    "backlog_note": ga_backlog_note,
                    "fresh_track": "Pull top 2–4 last-24h SEBI / RBI / PIB / Indian Economy items via free RSS",
                    "format": "hinglish_roman_story_capsule",
                    "mcq_count": 10,
                    "new_mcqs": ga_new,
                    "cumulative_revision_mcqs": ga_rev,
                    "estimated_minutes": 25,
                },
                "quant": {
                    "syllabus_ref": q_ref,
                    "topic": q_topic,
                    "subtopics": q_subs,
                    "difficulty": q_diff,
                    "mode": "quiz_only_no_lesson",
                    "total_questions": 15,
                    "new_questions": q_new,
                    "cumulative_revision_questions": q_rev,
                    "dual_solution_required": ["shortcut_method", "detailed_explanation"],
                    "estimated_minutes": 30,
                },
                "reasoning": {
                    "syllabus_ref": r_ref,
                    "topic": r_topic,
                    "subtopics": r_subs,
                    "difficulty": r_diff,
                    "mode": "quiz_only_no_lesson",
                    "total_questions": 15,
                    "new_questions": r_new,
                    "cumulative_revision_questions": r_rev,
                    "dual_solution_required": ["shortcut_method", "detailed_explanation"],
                    "estimated_minutes": 30,
                },
                "descriptive_english": {
                    **desc_task,
                    "evaluator_persona": "Strict 20-Year SEBI Grade A Management & English Mentor",
                    "estimated_minutes": 40,
                },
            },
        })

    # Verify counts
    counts = {"essay": 0, "precis": 0, "rc": 0}
    for d in days:
        counts[d["modules"]["descriptive_english"]["task_type"]] += 1

    output = {
        "metadata": {
            "title": "SEBI Grade A (General Stream) — Phase I Paper 1 & Phase II Paper 1 45-Day Master Roadmap",
            "version": "1.0.0",
            "last_updated": "2026-12-28",
            "exam_cycle": "SEBI Officer Grade A (Assistant Manager) 2026 (Advance Intimation Dec 23, 2026; Detailed Notification due Jan 29, 2027)",
            "start_date": START_DATE.isoformat(),
            "end_date": (START_DATE + dt.timedelta(days=44)).isoformat(),
            "syllabus_reference": "syllabus_p1_desc.md",
            "companion_paper2_reference": "syllabus sebi.docx & plan_45d.txt (Google Drive)",
            "total_days": 45,
            "daily_study_budget_minutes": 125,
            "pedagogy": {
                "quant": "No pre-reading lessons. 15 cumulative Qs/day (Shortcut Method + Detailed Explanation).",
                "reasoning": "No pre-reading lessons. 15 cumulative Qs/day (Shortcut Method + Detailed Explanation).",
                "ga": "Daily Roman-script Hinglish Story Capsule (Fresh 24h + Aug–Dec 2026 Backlog) + Fact-Lock Box + 10 cumulative MCQs.",
                "descriptive_english": "3-2-2 Weekly Split (Mon/Wed/Fri Essay, Tue/Thu Précis, Sat/Sun RC) evaluated by 20-year SEBI mentor persona.",
            },
            "descriptive_english_distribution": counts,
            "free_stack": {
                "hosting": "GitHub Pages / Vercel / Cloudflare Pages (₹0)",
                "automation": "GitHub Actions daily cron (₹0)",
                "news_sources": "Official RBI, SEBI, PIB & Economy RSS feeds (₹0)",
                "ai_engine": "Google Gemini API Free Tier via Google AI Studio (₹0)",
                "storage": "Browser localStorage + JSON export/import (₹0)",
            },
        },
        "days": days,
    }

    out_path = Path(__file__).resolve().parent.parent / "plan_45d_p1_desc.json"
    out_path.write_text(json.dumps(output, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"Wrote {out_path} ({len(days)} days, distribution: {counts})")

if __name__ == "__main__":
    main()
