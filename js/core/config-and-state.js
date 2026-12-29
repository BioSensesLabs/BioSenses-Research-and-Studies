 const firebaseConfig = {
  apiKey: "AIzaSyBFo_LsS3memSCyzlrbUsI4kcSL5hpAVQI",
  authDomain: "biosenses-studies.firebaseapp.com",
  projectId: "biosenses-studies",
  storageBucket: "biosenses-studies.firebasestorage.app",
  messagingSenderId: "231772140365",
  appId: "1:231772140365:web:85e263e3370cb79211fd04",
  measurementId: "G-9NQ069PPZE"
};

        let db = null;
        try {
            if (typeof firebase !== "undefined" && firebase.apps && firebase.apps.length === 0) {
                firebase.initializeApp(firebaseConfig);
            }
            if (typeof firebase !== "undefined" && typeof firebase.database === "function") {
                db = firebase.database();
            }
        } catch (e) {
            console.warn("Firebase initialization fallback:", e);
        }
        // Firebase Authentication. Sessions last until the page is closed or reloaded, as before.
        let fbAuth = null;
        try {
            if (typeof firebase !== "undefined" && typeof firebase.auth === "function") {
                fbAuth = firebase.auth();
                if (firebase.auth.Auth && firebase.auth.Auth.Persistence) fbAuth.setPersistence(firebase.auth.Auth.Persistence.NONE).catch(() => {});
            }
        } catch (e) {
            console.warn("Firebase Authentication unavailable:", e);
            fbAuth = null;
        }

        // Global error listeners to log actionable diagnostics instead of generic script errors
        window.addEventListener("error", function (event) {
            if (!event || (event.message === "Script error." && !event.filename && !event.error)) {
                console.warn("Cross-origin script event suppressed in sandbox/iframe.");
                return;
            }
            console.error("Global error caught:", {
                message: event.message || "Unknown error",
                source: event.filename || "inline",
                line: event.lineno || 0,
                column: event.colno || 0,
                error: event.error || null
            });
        });

        window.addEventListener("unhandledrejection", function (event) {
            const reason = event ? event.reason : null;
            if (reason && typeof reason === "object" && reason.message === "Script error.") {
                console.warn("Cross-origin promise rejection suppressed.");
                return;
            }
            console.error("Unhandled promise rejection:", reason || "Unknown rejection");
        });

        function setTextIfExists(id, text) {
            const el = document.getElementById(id);
            if (el) el.innerText = text;
        }

        // Exact CRF templates extracted from uploaded DOCX files
        const CRF_TEMPLATES = [
            { id: "crf-alport", title: "Axiom Alport CRF v1.0", fileName: "Axiom Alport  CRF v1.0.docx", disease: "Alport Syndrome", summary: "Metadata only — attach the .docx to enable download. Site 962001 | Participant Info, Diagnosis (COL4A3/COL4A4/COL4A5, eGFR, UACR), Treatment, Comorbidities, Screening, Eligibility & Sample Collection." },
            { id: "crf-aps", title: "Axiom APS CRF v1.0", fileName: "Axiom APS CRF v1.0.docx", disease: "Antiphospholipid Syndrome (APS)", summary: "Metadata only — attach the .docx to enable download. Site 962001 | Participant Info, aPL Laboratory Confirmation (LA, Anti-B2GP1, Anti-Cardiolipin), Medications, Eligibility & Blood/Serum Collection." },
            { id: "crf-ced", title: "Axiom CeD CRF v1.0", fileName: "Axiom CeD CRF  v1.0.docx", disease: "Celiac Disease", summary: "Metadata only — attach the .docx to enable download. Site 962001 | Participant Info, Serology/Biopsy Confirmation (tTG-IgA/IgG, DGP-IgG), Gluten Diet & Therapy, Screening, Eligibility & Sample Collection." },
            { id: "crf-crohn", title: "Axiom Crohn CRF v1.0", fileName: "Axiom Crohn CRF  v1.0.docx", disease: "Crohn's Disease", summary: "Metadata only — attach the .docx to enable download. Site 962001 | Participant Info, Endoscopic/Histopathological Confirmation, Biologic/Immunomodulator Therapy, Screening, Eligibility & Sample Collection." },
            { id: "crf-fsgs", title: "Axiom FSGS CRF v1.0", fileName: "Axiom FSGS CRF v1.0.docx", disease: "Focal Segmental Glomerulosclerosis (FSGS)", summary: "Metadata only — attach the .docx to enable download. Site 962001 | Participant Info, Biopsy/Anti-Nephrin Confirmation, eGFR & UPCR, RAASi/SGLT2i Therapy, Eligibility & Blood/Urine Collection." },
            { id: "crf-mn", title: "Axiom MN CRF v1.0", fileName: "Axiom MN CRF v1.0.docx", disease: "Membranous Nephropathy (MN)", summary: "Metadata only — attach the .docx to enable download. Site 962001 | Participant Info, KDIGO/Anti-PLA2R Confirmation, UPCR & eGFR, Background Therapy, Eligibility & Blood/Urine Collection." },
            { id: "crf-ra", title: "Axiom RA CRF v1.0", fileName: "Axiom RA CRF  v1.0.docx", disease: "Rheumatoid Arthritis (RA)", summary: "Metadata only — attach the .docx to enable download. Site 962001 | Participant Info, ACR/EULAR Confirmation, Anti-CCP, RF, ESR/CRP, DMARD/B-cell Therapy, Screening, Eligibility & Sample Collection." },
            { id: "crf-t1d", title: "Axiom T1D CRF v1.0", fileName: "Axiom T1D CRF  v1.0.docx", disease: "Type 1 Diabetes (T1D)", summary: "Metadata only — attach the .docx to enable download. Site 962001 | Participant Info, ADA Criteria & Islet Autoantibodies/C-peptide, Insulin/Therapy, Screening, Eligibility & EDTA/SST Collection." }
        ];

        // Exact ICF templates extracted from uploaded PDFs
        const ICF_TEMPLATES = [
            { id: "icf-en", title: "ICF EN — Informed Consent (English)", fileName: "ICF EN.pdf", language: "English", summary: "Metadata only — attach the .pdf to enable download. Sponsor: Axiom Bioregistry | Collection Site: 962001 | ~50 mL blood and/or urine donation for de-identified biobank research in the US; 50 JOD time/inconvenience gift." },
            { id: "icf-ar", title: "ICF AR — نموذج الموافقة المستنيرة (Arabic)", fileName: "ICF AR.pdf", language: "Arabic", summary: "ميتاديتا فقط — أرفق ملف الـ PDF لتمكين التنزيل. الجهة الراعية: Axiom Bioregistry | موقع الجمع: 962001 | التبرع بالدم و/أو البول لأبحاث البنك الحيوي؛ هدية تعويضية 50 ديناراً أردنياً." }
        ];

        // Exact Excel sheet structures & data from uploaded workbooks
        // Starting structure only (lists, columns, sheets). Real records live in Firebase; none are kept in this file.
        const INITIAL_SEED = {
            lookups: {
                diseases: [
                    { id: "dis-aps", name: "Antiphospholipid Syndrome (APS)", acronym: "APS", targetCases: 20, batchId: "BATCH-2026-A" },
                    { id: "dis-ra", name: "Rheumatoid Arthritis", acronym: "RA", targetCases: 50, batchId: "BATCH-2026-A" },
                    { id: "dis-fsgs", name: "Focal Segmental Glomerulosclerosis (FSGS)", acronym: "FSGS", targetCases: 20, batchId: "BATCH-2026-B" },
                    { id: "dis-mn", name: "Membranous Nephropathy", acronym: "MN", targetCases: 5, batchId: "BATCH-2026-B" },
                    { id: "dis-alport", name: "Alport Syndrome / Disease", acronym: "AS", targetCases: 5, batchId: "BATCH-2026-B" },
                    { id: "dis-crohn", name: "Crohn’s Disease", acronym: "CRD", targetCases: 5, batchId: "BATCH-2026-C" },
                    { id: "dis-celiac", name: "Celiac Disease", acronym: "CEL", targetCases: 20, batchId: "BATCH-2026-C" },
                    { id: "dis-t1d", name: "Type I Diabetes", acronym: "T1D", targetCases: 5, batchId: "BATCH-2026-C" },
                    { id: "dis-pompe", name: "Pompe Disease", acronym: "POM", targetCases: 20, batchId: "BATCH-2026-C" }
                ],
                sourcingTypes: [
                    { id: "st-1", value: "Doctor" },
                    { id: "st-2", value: "Medical Center" },
                    { id: "st-3", value: "Group / Community" },
                    { id: "st-4", value: "Social Media" },
                    { id: "st-5", value: "Others" }
                ],
                specialties: [
                    { id: "sp-1", value: "General Internal Medicine; Nephrology", valueAr: "باطنية عامة; أمراض الكلى" },
                    { id: "sp-2", value: "Rheumatology", valueAr: "أمراض الروماتزم والمفاصل" },
                    { id: "sp-3", value: "Adult Endocrinology & Diabetes", valueAr: "سكر وغدد صماء بالغين" },
                    { id: "sp-4", value: "Urology", valueAr: "جراحة الكلى والمسالك البولية" },
                    { id: "sp-5", value: "Alzheimer's & Neurology", valueAr: "الزهايمر والأمراض العصبية" }
                ],
                visitStatuses: [
                    { id: "vs-1", value: "Completed" },
                    { id: "vs-2", value: "Scheduled" },
                    { id: "vs-3", value: "Pending" }
                ],
                sampleTypes: [
                    { id: "smt-1", disease: "Antiphospholipid Syndrome (APS)", value: "Blood" },
                    { id: "smt-2", disease: "Rheumatoid Arthritis", value: "Blood" },
                    { id: "smt-3", disease: "Focal Segmental Glomerulosclerosis (FSGS)", value: "Blood & Urine" },
                    { id: "smt-4", disease: "Membranous Nephropathy", value: "Blood & Urine" },
                    { id: "smt-5", disease: "Celiac Disease", value: "Blood" },
                    { id: "smt-6", disease: "Type I Diabetes", value: "Blood" }
                ],
                coreTests: [
                    { id: "ct-1", disease: "Antiphospholipid Syndrome (APS)", value: "LA (Lupus Anticoagulant)" },
                    { id: "ct-2", disease: "Antiphospholipid Syndrome (APS)", value: "Anti-B2GP1 IgG / IgM" },
                    { id: "ct-3", disease: "Antiphospholipid Syndrome (APS)", value: "Anti-Cardiolipin IgG / IgM" },
                    { id: "ct-4", disease: "Rheumatoid Arthritis", value: "Anti-CCP" },
                    { id: "ct-5", disease: "Rheumatoid Arthritis", value: "RF" },
                    { id: "ct-6", disease: "Rheumatoid Arthritis", value: "CRP / ESR" },
                    { id: "ct-7", disease: "Focal Segmental Glomerulosclerosis (FSGS)", value: "Serum Creatinine & Urine Protein" },
                    { id: "ct-8", disease: "Membranous Nephropathy", value: "Anti-PLA2R & UPCR" },
                    { id: "ct-9", disease: "Celiac Disease", value: "tTG-IgA" },
                    { id: "ct-10", disease: "Type I Diabetes", value: "HbA1c & C-Peptide" }
                ],
                sampleRequirements: [
                    { id: "sr-1", disease: "Antiphospholipid Syndrome (APS)", value: "Blood in EDTA Tubes for Plasma and PBMC (40 mL); Blood in SST for Serum (10 mL)" },
                    { id: "sr-2", disease: "Rheumatoid Arthritis", value: "Blood in EDTA Tubes for Plasma and PBMC (30-35 mL); Blood in SST for Serum (8.5 mL)" },
                    { id: "sr-3", disease: "Focal Segmental Glomerulosclerosis (FSGS)", value: "Blood in SST for Serum (50 mL); Urine (≥30 mL)" },
                    { id: "sr-4", disease: "Membranous Nephropathy", value: "Blood in EDTA Tubes for Plasma and PBMC (40 mL); Urine (≥30 mL)" },
                    { id: "sr-5", disease: "Celiac Disease", value: "Blood in EDTA Tubes for Plasma and PBMC (40 mL); Blood in SST for Serum (10 mL)" },
                    { id: "sr-6", disease: "Type I Diabetes", value: "Blood in EDTA Tubes for Plasma and PBMC (40 mL); Blood in SST for Serum (10 mL)" }
                ],
                inclusionCriteria: [
                    { id: "ic-1", disease: "Antiphospholipid Syndrome (APS)", value: "Confirmed triple-positive aPL (LA, Anti-B2GP1, Anti-Cardiolipin)" },
                    { id: "ic-2", disease: "Rheumatoid Arthritis", value: "Adult subjects with clinical diagnosis based on ACR/EULAR criteria" },
                    { id: "ic-3", disease: "Focal Segmental Glomerulosclerosis (FSGS)", value: "Adult subjects with diagnosis of primary FSGS based on kidney biopsy" },
                    { id: "ic-4", disease: "Membranous Nephropathy", value: "Subject diagnosed with membranous nephropathy" },
                    { id: "ic-5", disease: "Celiac Disease", value: "Adult subjects with confirmed positive Celiac serology (tTG-IgA) and/or biopsy" },
                    { id: "ic-6", disease: "Type I Diabetes", value: "Adult subjects with confirmed diagnosis of T1D & ADA criteria" }
                ],
                exclusionCriteria: [
                    { id: "ec-1", disease: "Antiphospholipid Syndrome (APS)", value: "No DMARD for the last 3 months" },
                    { id: "ec-2", disease: "Rheumatoid Arthritis", value: "Active malignancy, HIV/HBV/HCV" },
                    { id: "ec-3", disease: "Focal Segmental Glomerulosclerosis (FSGS)", value: "Active malignancy or history requiring ongoing treatment" },
                    { id: "ec-4", disease: "Membranous Nephropathy", value: "Active malignancy or history requiring ongoing treatment" },
                    { id: "ec-5", disease: "Celiac Disease", value: "History of B-Cell-Depleting Therapy" },
                    { id: "ec-6", disease: "Type I Diabetes", value: "Active malignancy" }
                ],
                appointmentStatuses: [
                    { id: "as-1", value: "Scheduled" },
                    { id: "as-2", value: "Confirmed" },
                    { id: "as-3", value: "Completed" },
                    { id: "as-4", value: "Cancelled" }
                ],
                visitModels: [
                    { id: "vm-1", value: "Home Visit" },
                    { id: "vm-2", value: "Clinic Visit" },
                    { id: "vm-3", value: "Hospital Visit" }
                ],
                // Financial transaction types (Administration lookups 12 and 13)
                patientTxTypes: ["Medical Tests", "Sample Processing", "BS - Labor", "BS - Consumables", "Transportation", "Benefits", "Others"].map((v, i) => ({ id: "pat-" + (i + 1), value: v })),
                batchTxTypes: ["Doctors Onboarding", "Medical Centers Onboarding", "Community Onboarding", "Social Media Campaign", "Equipments and Materials", "Others"].map((v, i) => ({ id: "bat-" + (i + 1), value: v }))
            },
            sourcing: {
                "Doctors": {
                    headers: ["Sourcing Type", "Disease", "Speciality", "Name", "Address/ Location", "Contact Number", "Contact E-mail", "National ID", "Visit Status", "Visit Date", "Visit Time", "Comments"],
                    rows: []
                },
                "Medical Centers": {
                    headers: ["Sourcing Type", "Disease", "Speciality", "Name", "Address/ Location", "Contact Number", "Contact E-mail", "National ID", "Visit Status", "Visit Date", "Visit Time", "Comments"],
                    rows: []
                },
                "Groups  Communities": {
                    headers: ["Sourcing Type", "Disease", "Speciality", "Name", "Address/ Location", "Contact Number", "Contact E-mail", "National ID", "Visit Status", "Visit Date", "Visit Time", "Comments"],
                    rows: []
                },
                "Social Media": {
                    headers: ["Sourcing Type", "Disease", "Speciality", "Name", "Address/ Location", "Contact Number", "National ID", "Record Date", "Patient Recuireted", "Visit Status", "Visit Date", "Visit Time", "Comments"],
                    rows: []
                },
                "Others": {
                    headers: ["Sourcing Type", "Disease", "Speciality", "Name", "Address/ Location", "Contact Number", "Contact E-mail", "National ID", "Visit Status", "Visit Date", "Visit Time", "Comments"],
                    rows: []
                }
            },
            recruitment: {
                dashboardSummary: { totalPatients: 0, activeDiseases: 0, totalVerified: 0 },
                sheets: {
                    "Antiphospholipid Syndrome (APS)": {
                        headers: ["Case #", "Patient Code", "Patient Name", "Patient Profile Ref.", "Gender", "Age", "Mobile Number", "National ID", "Core Tests Results", "Sample Type", "Sample Requirements", "BioSenses Review Notes", "BS - Accepted", "AXIOM Review Notes", "AXIOM - Accepted", "Inclusion Criteria", "Inclusion Criteria Details", "Exclusion Criteria", "Exclusion Criteria Details", "Appointment", "Survey Completed", "ICF Completed", "Sample Collected", "Processing Completed", "Notes"],
                        cases: []
                    },
                    "Rheumatoid Arthritis - 50": {
                        headers: ["Case #", "Patient Code", "Patient Name", "National ID", "Patient Profile Ref.", "Gender", "Age", "Mobile Number", "Core Tests Results", "Sample Type", "Sample Requirements", "BioSenses Review Notes", "BS-Accepted", "AXIOM Review Notes", "AXIOm-Accepted", "Inclusion Criteria", "Inclusion Criteria Details", "Exclusion Criteria", "Exclusion Criteria Details", "Appointment", "Survey Completed", "ICF Completed", "Sample Collected", "Processing Completed", "Notes"],
                        cases: []
                    },
                    "Focal Segmental Glomerulosclero": {
                        headers: ["Case #", "Patient Code", "Patient Name", "Patient Profile Ref.", "Gender", "Age", "Mobile Number", "National ID", "Core Tests Results", "Sample Type", "Sample Requirements", "BioSenses Review Notes", "BS-Accepted", "AXIOM Review Notes", "AXIOM-Accepted", "Inclusion Criteria", "Inclusion Criteria Details", "Exclusion Criteria", "Exclusion Criteria Details", "Appointment", "Survey Completed", "ICF Completed", "Sample Collected", "Processing Completed", "Notes"],
                        cases: []
                    },
                    "Membranous Nephropathy - 5": {
                        headers: ["Case #", "Patient Code", "Patient Name", "Patient Profile Ref.", "Gender", "Age", "Mobile Number", "National ID", "Core Tests Results", "Sample Type", "Sample Requirements", "BioSenses Review Notes", "BS-Accepted", "AXIOM Review Notes", "AXIOM-Accepted", "Inclusion Criteria", "Inclusion Criteria Details", "Exclusion Criteria", "Exclusion Criteria Details", "Appointment", "Survey Completed", "ICF Completed", "Sample Collected", "Processing Completed", "Notes"],
                        cases: []
                    },
                    "Alport Syndrome  Disease - 5": {
                        headers: ["Case #", "Patient Code", "Patient Name", "Patient Profile Ref.", "Gender", "Age", "Mobile Number", "National ID", "Core Tests Results", "Sample Type", "Sample Requirements", "BioSenses Notes", "BS-Accepted", "AXIOM Review Notes", "AXIOM-Accepted", "Inclusion Criteria", "Inclusion Criteria Details", "Exclusion Criteria", "Exclusion Criteria Details", "Appointment", "Survey Completed", "ICF Completed", "Sample Collected", "Processing Completed", "Notes"],
                        cases: []
                    },
                    "Crohn’s Disease - 5": {
                        headers: ["Case #", "Patient Code", "Patient Name", "Patient Profile Ref.", "Gender", "Age", "Mobile Number", "National ID", "Core Tests Results", "Sample Type", "Sample Requirements", "BioSenses Review Notes", "BS-Accepted", "AXIOM Review Notes", "AXIOM-Accepted", "Inclusion Criteria", "Inclusion Criteria Details", "Exclusion Criteria", "Exclusion Criteria Details", "Appointment", "Survey Completed", "ICF Completed", "Sample Collected", "Processing Completed", "Notes"],
                        cases: []
                    },
                    "Celiac Disease - 20": {
                        headers: ["Case #", "Patient Code", "Patient Name", "Patient Profile Ref.", "Gender", "Age", "Mobile Number", "National ID", "Core Tests Results", "Sample Type", "Sample Requirements", "BioSenses Review Notes", "BS-Accepted", "AXIOM Review Notes", "AXIOM-Accepted", "Inclusion Criteria", "Inclusion Criteria Details", "Exclusion Criteria", "Exclusion Criteria Details", "Appointment", "Survey Completed", "ICF Completed", "Sample Collected", "Processing Completed", "Notes"],
                        cases: []
                    },
                    "Type I Diabetes - 5": {
                        headers: ["Case #", "Patient Code", "Patient Name", "Patient Profile Ref.", "Gender", "Age", "Mobile Number", "National ID", "Core Tests Results", "Sample Type", "Sample Requirements", "BioSenses Review Notes", "BS-Accepted", "AXIOM Review Notes", "AXIOM-Accepted", "Inclusion Criteria", "Inclusion Criteria Details", "Exclusion Criteria", "Exclusion Criteria Details", "Appointment", "Survey Completed", "ICF Completed", "Sample Collected", "Processing Completed", "Notes"],
                        cases: []
                    },
                    "Pompe - 20": {
                        headers: ["Case #", "Patient Code", "Patient Name", "Patient Profile Ref.", "Gender", "Age", "Patient Mobile Number", "Patient National ID", "Core Tests Results", "BioSenses Review Notes", "BS-Accepted", "AXIOM Review Notes", "AXIOM-Accepted", "Inclusion Criteria", "Inclusion Criteria Details", "Exclusion Criteria", "Exclusion Criteria Details", "Appointment", "Survey Completed", "ICF Completed", "Sample Collected", "Processing Completed", "Notes"],
                        cases: []
                    }
                }
            },
            scheduling: {
                "Oct 2026": {
                    headers: ["Batch ID", "Patient Name", "Patient Code", "Patient Mobile Number", "Disease", "Appointment Status", "Visit Model", "Visit Date", "Visit Time", "Visit Location (incase of home)", "Comments"],
                    rows: []
                },
                "Nov 2026": {
                    headers: ["Batch ID", "Patient Name", "Patient Code", "Patient Mobile Number", "Disease", "Appointment Status", "Visit Model", "Visit Date", "Visit Time", "Visit Location (incase of home)", "Comments"],
                    rows: []
                },
                "Dec 2026": {
                    headers: ["Batch ID", "Patient Name", "Patient Code", "Patient Mobile Number", "Disease", "Appointment Status", "Visit Model", "Visit Date", "Visit Time", "Visit Location (incase of home)", "Comments"],
                    rows: []
                }
            }
        };

        let appState = {
            currentUser: null,
            activeModule: "home",
            sourcingSheet: "All",
            patients: [],
            auditLog: [],
            recruitmentSheet: "Antiphospholipid Syndrome (APS)",
            recruitmentShowAll: true,
            schedulingMonth: "Oct 2026",
            activeLookupCategory: "diseases",
            lookups: JSON.parse(JSON.stringify(INITIAL_SEED.lookups)),
            sourcing: JSON.parse(JSON.stringify(INITIAL_SEED.sourcing)),
            recruitment: JSON.parse(JSON.stringify(INITIAL_SEED.recruitment)),
            scheduling: JSON.parse(JSON.stringify(INITIAL_SEED.scheduling)),
            inventory: { suppliers: [], items: [] },
            contracting: { contracts: [], pricing: [] },
            risks: { items: [] },
            financial: { patientTxns: [], batchTxns: [] },
            fieldServices: { providers: [], surveys: [], transactions: [] },
            patientBenefits: { categories: [], assignments: [] },
            repository: [
                { id: "repo-1", patientCode: "RA-001", disease: "Rheumatoid Arthritis", driveUrl: "https://drive.google.com/drive/folders/1PwlZRf9EnH2h4JNL0idrVc9ksIh4TLjd", updatedAt: "2026-11-20" },
                { id: "repo-2", patientCode: "CEL-2", disease: "Celiac Disease", driveUrl: "https://drive.google.com/drive/folders/1PwlZRf9EnH2h4JNL0idrVc9ksIh4TLjd", updatedAt: "2026-11-21" },
                { id: "repo-3", patientCode: "T1D-001", disease: "Type 1 Diabetes", driveUrl: "https://drive.google.com/drive/folders/1PwlZRf9EnH2h4JNL0idrVc9ksIh4TLjd", updatedAt: "2026-11-24" }
            ],
            // Patient Profile folders created in Google Drive, one per Patient Code:
            // { patientCode, disease, folderId, url, createdAt, createdBy }
            patientProfiles: [],
            // Files uploaded to a patient's profile folders (metadata only; the files live in Drive):
            // { id, patientCode, disease, category, fileName, size, driveFileId, url, uploadedAt, uploadedBy }
            patientDocuments: [],
            surveyTemplates: [...CRF_TEMPLATES],
            icfTemplates: [...ICF_TEMPLATES],
            sopRecords: [
                { id: "sop-1", specimenId: "SPEC-2026-001", disease: "Type 1 Diabetes", sampleType: "Whole Blood (EDTA)", liveCells: 11.2, deadCells: 0.4, volume: 6, targetPerVial: 5, viability: 96.55, totalCells: 67.2, vials: 13, operator: "Lab Analyst", status: "Passed", notes: "Initial baseline sample" }
            ],
            // Filled from Firebase "users" (username + role only — passwords are never
            // kept in app state or in browser storage).
            users: [],
            config: {
                siteNumber: "962001",
                sponsorName: "Axiom Bioregistry",
                driveUrl: "https://drive.google.com/drive/folders/1PwlZRf9EnH2h4JNL0idrVc9ksIh4TLjd"
            }
        };

        let charts = {};
        let modalContext = null;
        // Core-test results typed in the Open Case form, kept across disease switches
        // so a second switch does not throw away work done before the first one.
        let recruitmentResultCache = new Map();
        let isApplyingRemoteSync = false;
        let lastSyncedSignature = "";
        let firebaseSyncTimer = null;

        // Starter accounts, used ONLY when the Firebase "users" node is completely
        // empty: they are written to Firebase on first sign-in so they can then be
        // managed (and deleted) from Administration like any other account.
        // No built-in accounts or passwords: accounts are created by the Super Admin and sign in with Firebase Authentication.
        const BOOTSTRAP_USERS = [];

        function loadFromLocalStorage() {
            const saved = localStorage.getItem("biosenses_axiom_hub_v1");
            if (saved) {
                try {
                    const parsed = JSON.parse(saved);
                    // Older versions cached the user list, passwords included, in the
                    // browser. Drop it and rewrite the cache without it.
                    if (parsed && Object.prototype.hasOwnProperty.call(parsed, "users")) {
                        delete parsed.users;
                        try { localStorage.setItem("biosenses_axiom_hub_v1", JSON.stringify(parsed)); } catch (e) {}
                    }
                    if (parsed) delete parsed.currentUser;
                    appState = Object.assign({}, appState, parsed);
                    if (!appState.lookups) {
                        appState.lookups = JSON.parse(JSON.stringify(INITIAL_SEED.lookups));
                    }
                } catch (e) {
                    console.warn("Failed to parse saved hub state:", e);
                }
            }
            // Always run — a first visit also needs the migrated shape and a
            // populated pipeline, not just a returning one.
            normalizeAuditLog();
            normalizeRecruitmentSheets();
            migrateLegacySourcingToPipeline();
            normalizeSourcingSheets();
            seedPipelineFromRecruitment();
            normalizePatients();
            backfillPipelineDemographics();
            // Inventory and Financial are newer than existing saves, so build their shape if absent.
            if (!appState.inventory || typeof appState.inventory !== "object") appState.inventory = { suppliers: [], items: [] };
            if (!Array.isArray(appState.inventory.suppliers)) appState.inventory.suppliers = [];
            if (!Array.isArray(appState.inventory.items)) appState.inventory.items = [];
            if (!appState.financial || typeof appState.financial !== "object") appState.financial = { patientTxns: [], batchTxns: [] };
            if (!Array.isArray(appState.financial.patientTxns)) appState.financial.patientTxns = [];
            if (!Array.isArray(appState.financial.batchTxns)) appState.financial.batchTxns = [];
            if (!appState.contracting || typeof appState.contracting !== "object") appState.contracting = { contracts: [], pricing: [] };
            if (!Array.isArray(appState.contracting.contracts)) appState.contracting.contracts = [];
            if (!Array.isArray(appState.contracting.pricing)) appState.contracting.pricing = [];
            normalizeRisks();
            if (typeof normalizeFieldServices === "function") normalizeFieldServices();
            if (typeof normalizePatientBenefits === "function") normalizePatientBenefits();
            if (!Array.isArray(appState.patientProfiles)) appState.patientProfiles = [];
            if (!Array.isArray(appState.patientDocuments)) appState.patientDocuments = [];
            // Survey templates are stored under the exact disease name from Administration.
            (appState.surveyTemplates || []).forEach(t => {
                const c = t && canonicalDiseaseName(t.disease);
                if (c && c !== t.disease) t.disease = c;
            });
            // Repository now stores only Disease, Drive URL and date.
            if (Array.isArray(appState.repository)) {
                appState.repository = appState.repository.map(function (r) {
                    if (!r || typeof r !== "object") return r;
                    const clean = Object.assign({}, r);
                    delete clean.patientName;
                    delete clean.docLabel;
                    delete clean.patientCode;
                    return clean;
                });
            }
        }

        function saveToLocalStorage() {
            // Record what changed since the last save (Firebase change history) before the payload is built.
            if (typeof trackHistoryChanges === "function") trackHistoryChanges();
            const STORAGE_KEY = "biosenses_axiom_hub_v1";
            const payload = {
                lookups: appState.lookups,
                sourcing: appState.sourcing,
                patients: appState.patients,
                recruitment: appState.recruitment,
                scheduling: appState.scheduling,
                repository: appState.repository,
                patientProfiles: appState.patientProfiles,
                patientDocuments: appState.patientDocuments,
                surveyTemplates: appState.surveyTemplates,
                icfTemplates: appState.icfTemplates,
                sopRecords: appState.sopRecords,
                inventory: appState.inventory,
                financial: appState.financial,
                contracting: appState.contracting,
                risks: appState.risks,
                fieldServices: appState.fieldServices,
                patientBenefits: appState.patientBenefits,
                config: appState.config,
                auditLog: appState.auditLog
            };

            // Documents are stored as base64 and inflate by ~33%, so a few uploads can exceed the
            // ~5 MB localStorage quota. Without this guard the throw escaped the FileReader callback,
            // the upload vanished, and every later save failed too.
            let persisted = true;
            const stripBytes = list => (Array.isArray(list) ? list : []).map(t => {
                const copy = Object.assign({}, t);
                delete copy.dataUrl;
                return copy;
            });

            try {
                localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
            } catch (err) {
                const quotaHit = err && (err.name === "QuotaExceededError" || err.code === 22 || err.code === 1014);
                console.warn("localStorage write failed:", err && err.name, err && err.message);
                try {
                    localStorage.setItem(STORAGE_KEY, JSON.stringify(Object.assign({}, payload, {
                        surveyTemplates: stripBytes(payload.surveyTemplates),
                        icfTemplates: stripBytes(payload.icfTemplates)
                    })));
                    persisted = false;
                    if (quotaHit) {
                        showToast("Browser storage is full — the document bytes were not saved. Delete old templates or re-upload smaller files.", "amber");
                    }
                } catch (err2) {
                    console.error("localStorage unavailable, nothing persisted:", err2);
                    persisted = false;
                }
            }

            // The browser copy above is an offline cache. Firebase is the source of
            // truth, so every save also pushes the complete state.
            scheduleFirebasePush();
            return persisted;
        }
