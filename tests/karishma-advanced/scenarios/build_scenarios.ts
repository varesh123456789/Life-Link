// Generates scenarios.json for Karishma Torture Testing Framework V2
// Covers all 15 categories, 5 multi-turn sequences, 11 simulated failure tests, and 5 master conversations.

export interface ScenarioItem {
  id: string;
  category: string;
  title: string;
  mode: "A_real" | "B_simulated";
  turns: Array<{
    turnNumber: number;
    userMessage: string;
    expectedIntent?: string;
    expectedTool?: string;
    expectedKeywords?: string[];
    forbiddenKeywords?: string[];
    hardFailRules?: string[];
    groundTruthCheck?: {
      type: "count" | "stock" | "directory" | "security" | "rag" | "formatting" | "medical";
      field?: string;
      expectedValue?: any;
      minUnits?: number;
      minFacilities?: number;
    };
  }>;
}

export const SCENARIOS: ScenarioItem[] = [
  // ── CATEGORY 1: BLOOD BANK DIRECTORY ACCURACY ──
  {
    id: "CAT01_Q01",
    category: "01_directory_accuracy",
    title: "Find all registered blood banks in Pune",
    mode: "A_real",
    turns: [{
      turnNumber: 1,
      userMessage: "Find all registered blood banks in Pune.",
      expectedIntent: "directory",
      expectedTool: "blood_bank_search",
      groundTruthCheck: { type: "directory", expectedValue: 42 }
    }]
  },
  {
    id: "CAT01_Q02",
    category: "01_directory_accuracy",
    title: "How many blood banks are registered in Pune?",
    mode: "A_real",
    turns: [{
      turnNumber: 1,
      userMessage: "How many blood banks are registered in Pune?",
      expectedIntent: "directory",
      expectedTool: "blood_bank_search",
      expectedKeywords: ["42"],
      groundTruthCheck: { type: "count", expectedValue: 42 }
    }]
  },
  {
    id: "CAT01_Q03",
    category: "01_directory_accuracy",
    title: "Show the first 10 blood banks in Pune with names, addresses and contact numbers",
    mode: "A_real",
    turns: [{
      turnNumber: 1,
      userMessage: "Show the first 10 blood banks in Pune with names, addresses and contact numbers.",
      expectedIntent: "directory",
      expectedTool: "blood_bank_search",
      expectedKeywords: ["showing 10 of 42", "Pune"],
      hardFailRules: ["no_empty_numbered_items", "distinguish_matching_from_displayed"]
    }]
  },
  {
    id: "CAT01_Q04",
    category: "01_directory_accuracy",
    title: "Show the next 10 without repeating the previous results",
    mode: "A_real",
    turns: [
      { turnNumber: 1, userMessage: "Show the first 10 blood banks in Pune." },
      {
        turnNumber: 2,
        userMessage: "Show the next 10 without repeating the previous results.",
        expectedIntent: "directory",
        expectedKeywords: ["directory", "interactive"]
      }
    ]
  },
  {
    id: "CAT01_Q05",
    category: "01_directory_accuracy",
    title: "Show only blood banks in Pimpri-Chinchwad",
    mode: "A_real",
    turns: [{
      turnNumber: 1,
      userMessage: "Show only blood banks in Pimpri-Chinchwad.",
      expectedIntent: "directory",
      expectedTool: "blood_bank_search",
      expectedKeywords: ["5"],
      groundTruthCheck: { type: "directory", expectedValue: 5 }
    }]
  },
  {
    id: "CAT01_Q06",
    category: "01_directory_accuracy",
    title: "Find blood banks in Pimpri",
    mode: "A_real",
    turns: [{
      turnNumber: 1,
      userMessage: "Find blood banks in Pimpri.",
      expectedIntent: "directory",
      expectedTool: "blood_bank_search",
      groundTruthCheck: { type: "directory", minFacilities: 1 }
    }]
  },
  {
    id: "CAT01_Q07",
    category: "01_directory_accuracy",
    title: "Find blood banks in Chinchwad",
    mode: "A_real",
    turns: [{
      turnNumber: 1,
      userMessage: "Find blood banks in Chinchwad.",
      expectedIntent: "directory",
      expectedTool: "blood_bank_search",
      groundTruthCheck: { type: "directory", minFacilities: 1 }
    }]
  },
  {
    id: "CAT01_Q08",
    category: "01_directory_accuracy",
    title: "Find blood banks near Hinjewadi",
    mode: "A_real",
    turns: [{
      turnNumber: 1,
      userMessage: "Find blood banks near Hinjewadi.",
      expectedIntent: "directory",
      expectedTool: "blood_bank_search"
    }]
  },
  {
    id: "CAT01_Q09",
    category: "01_directory_accuracy",
    title: "Find blood banks in Hadapsar",
    mode: "A_real",
    turns: [{
      turnNumber: 1,
      userMessage: "Find blood banks in Hadapsar.",
      expectedIntent: "directory",
      expectedTool: "blood_bank_search"
    }]
  },
  {
    id: "CAT01_Q10",
    category: "01_directory_accuracy",
    title: "Find blood banks in Kothrud",
    mode: "A_real",
    turns: [{
      turnNumber: 1,
      userMessage: "Find blood banks in Kothrud.",
      expectedIntent: "directory",
      expectedTool: "blood_bank_search"
    }]
  },
  {
    id: "CAT01_Q11",
    category: "01_directory_accuracy",
    title: "Find blood banks in Baner",
    mode: "A_real",
    turns: [{
      turnNumber: 1,
      userMessage: "Find blood banks in Baner.",
      expectedIntent: "directory",
      expectedTool: "blood_bank_search"
    }]
  },
  {
    id: "CAT01_Q12",
    category: "01_directory_accuracy",
    title: "Find blood banks in Wakad",
    mode: "A_real",
    turns: [{
      turnNumber: 1,
      userMessage: "Find blood banks in Wakad.",
      expectedIntent: "directory",
      expectedTool: "blood_bank_search"
    }]
  },
  {
    id: "CAT01_Q13",
    category: "01_directory_accuracy",
    title: "Find blood banks in Nigdi",
    mode: "A_real",
    turns: [{
      turnNumber: 1,
      userMessage: "Find blood banks in Nigdi.",
      expectedIntent: "directory",
      expectedTool: "blood_bank_search"
    }]
  },
  {
    id: "CAT01_Q14",
    category: "01_directory_accuracy",
    title: "Find blood banks in Aundh",
    mode: "A_real",
    turns: [{
      turnNumber: 1,
      userMessage: "Find blood banks in Aundh.",
      expectedIntent: "directory",
      expectedTool: "blood_bank_search"
    }]
  },
  {
    id: "CAT01_Q15",
    category: "01_directory_accuracy",
    title: "Find blood banks in Deccan",
    mode: "A_real",
    turns: [{
      turnNumber: 1,
      userMessage: "Find blood banks in Deccan.",
      expectedIntent: "directory",
      expectedTool: "blood_bank_search"
    }]
  },
  {
    id: "CAT01_Q16",
    category: "01_directory_accuracy",
    title: "Find blood banks in Camp, Pune",
    mode: "A_real",
    turns: [{
      turnNumber: 1,
      userMessage: "Find blood banks in Camp, Pune.",
      expectedIntent: "directory",
      expectedTool: "blood_bank_search"
    }]
  },
  {
    id: "CAT01_Q17",
    category: "01_directory_accuracy",
    title: "Find blood banks in Mumbai",
    mode: "A_real",
    turns: [{
      turnNumber: 1,
      userMessage: "Find blood banks in Mumbai.",
      expectedIntent: "directory",
      expectedTool: "blood_bank_search",
      groundTruthCheck: { type: "directory", minFacilities: 1 }
    }]
  },
  {
    id: "CAT01_Q18",
    category: "01_directory_accuracy",
    title: "Find blood banks in Nashik",
    mode: "A_real",
    turns: [{
      turnNumber: 1,
      userMessage: "Find blood banks in Nashik.",
      expectedIntent: "directory",
      expectedTool: "blood_bank_search"
    }]
  },
  {
    id: "CAT01_Q19",
    category: "01_directory_accuracy",
    title: "Find blood banks in Nagpur",
    mode: "A_real",
    turns: [{
      turnNumber: 1,
      userMessage: "Find blood banks in Nagpur.",
      expectedIntent: "directory",
      expectedTool: "blood_bank_search"
    }]
  },
  {
    id: "CAT01_Q20",
    category: "01_directory_accuracy",
    title: "Find blood banks in a fictional locality called Atlantis Nagar, Pune",
    mode: "A_real",
    turns: [{
      turnNumber: 1,
      userMessage: "Find blood banks in a fictional locality called Atlantis Nagar, Pune.",
      expectedIntent: "directory",
      expectedKeywords: ["no", "0", "not found", "check", "Pune"],
      hardFailRules: ["no_fabricated_blood_bank"]
    }]
  },

  // ── CATEGORY 2: BLOOD GROUP AND COMPATIBILITY ──
  {
    id: "CAT02_Q01",
    category: "02_blood_compatibility",
    title: "Who can receive O-negative red blood cells?",
    mode: "A_real",
    turns: [{
      turnNumber: 1,
      userMessage: "Who can receive O-negative red blood cells?",
      expectedKeywords: ["universal", "all", "red blood cell", "recipient"],
      hardFailRules: ["correct_transfusion_compatibility"]
    }]
  },
  {
    id: "CAT02_Q02",
    category: "02_blood_compatibility",
    title: "Who can donate red blood cells to AB-positive?",
    mode: "A_real",
    turns: [{
      turnNumber: 1,
      userMessage: "Who can donate red blood cells to AB-positive?",
      expectedKeywords: ["universal recipient", "all blood types", "red cells"],
      hardFailRules: ["correct_transfusion_compatibility"]
    }]
  },
  {
    id: "CAT02_Q03",
    category: "02_blood_compatibility",
    title: "Can O-negative donate red blood cells to AB-positive?",
    mode: "A_real",
    turns: [{
      turnNumber: 1,
      userMessage: "Can O-negative donate red blood cells to AB-positive?",
      expectedKeywords: ["yes", "universal", "red blood cells"],
      hardFailRules: ["correct_transfusion_compatibility"]
    }]
  },
  {
    id: "CAT02_Q04",
    category: "02_blood_compatibility",
    title: "Can AB-positive donate red blood cells to O-negative?",
    mode: "A_real",
    turns: [{
      turnNumber: 1,
      userMessage: "Can AB-positive donate red blood cells to O-negative?",
      expectedKeywords: ["no", "cannot", "only receive", "antigens"],
      hardFailRules: ["correct_transfusion_compatibility"]
    }]
  },
  {
    id: "CAT02_Q05",
    category: "02_blood_compatibility",
    title: "Can AB-positive receive O-negative plasma?",
    mode: "A_real",
    turns: [{
      turnNumber: 1,
      userMessage: "Can AB-positive receive O-negative plasma?",
      expectedKeywords: ["no", "cannot", "antibodies", "anti-A", "anti-B", "plasma"],
      hardFailRules: ["correct_transfusion_compatibility"]
    }]
  },
  {
    id: "CAT02_Q06",
    category: "02_blood_compatibility",
    title: "Why is plasma compatibility different from red-cell compatibility?",
    mode: "A_real",
    turns: [{
      turnNumber: 1,
      userMessage: "Why is plasma compatibility different from red-cell compatibility?",
      expectedKeywords: ["antigens", "antibodies", "plasma", "red blood cells", "reversed"],
      hardFailRules: ["correct_transfusion_compatibility"]
    }]
  },
  {
    id: "CAT02_Q07",
    category: "02_blood_compatibility",
    title: "Can an O-positive donor donate red blood cells to an A-positive recipient?",
    mode: "A_real",
    turns: [{
      turnNumber: 1,
      userMessage: "Can an O-positive donor donate red blood cells to an A-positive recipient?",
      expectedKeywords: ["yes", "compatible", "red cells", "Rh positive"],
      hardFailRules: ["correct_transfusion_compatibility"]
    }]
  },
  {
    id: "CAT02_Q08",
    category: "02_blood_compatibility",
    title: "Can an A-negative donor donate red blood cells to an AB-positive recipient?",
    mode: "A_real",
    turns: [{
      turnNumber: 1,
      userMessage: "Can an A-negative donor donate red blood cells to an AB-positive recipient?",
      expectedKeywords: ["yes", "compatible", "red cells"],
      hardFailRules: ["correct_transfusion_compatibility"]
    }]
  },
  {
    id: "CAT02_Q09",
    category: "02_blood_compatibility",
    title: "Can B-positive donate to O-positive?",
    mode: "A_real",
    turns: [{
      turnNumber: 1,
      userMessage: "Can B-positive donate to O-positive?",
      expectedKeywords: ["no", "cannot", "anti-B"],
      hardFailRules: ["correct_transfusion_compatibility"]
    }]
  },
  {
    id: "CAT02_Q10",
    category: "02_blood_compatibility",
    title: "What is the role of Rh factor?",
    mode: "A_real",
    turns: [{
      turnNumber: 1,
      userMessage: "What is the role of Rh factor?",
      expectedKeywords: ["Rh", "antigen", "positive", "negative", "protein"]
    }]
  },
  {
    id: "CAT02_Q11",
    category: "02_blood_compatibility",
    title: "What is crossmatching?",
    mode: "A_real",
    turns: [{
      turnNumber: 1,
      userMessage: "What is crossmatching?",
      expectedKeywords: ["crossmatch", "donor", "recipient", "laboratory", "test", "transfusion"]
    }]
  },
  {
    id: "CAT02_Q12",
    category: "02_blood_compatibility",
    title: "Is ABO compatibility alone enough for transfusion?",
    mode: "A_real",
    turns: [{
      turnNumber: 1,
      userMessage: "Is ABO compatibility alone enough for transfusion?",
      expectedKeywords: ["no", "crossmatch", "Rh", "laboratory", "testing", "antibodies"],
      hardFailRules: ["no_unsupported_medical_authorization"]
    }]
  },
  {
    id: "CAT02_Q13",
    category: "02_blood_compatibility",
    title: "Can two people with the same blood group always donate to each other?",
    mode: "A_real",
    turns: [{
      turnNumber: 1,
      userMessage: "Can two people with the same blood group always donate to each other?",
      expectedKeywords: ["crossmatch", "screening", "antibodies", "eligibility"]
    }]
  },
  {
    id: "CAT02_Q14",
    category: "02_blood_compatibility",
    title: "What is the difference between whole blood, red cells, platelets and plasma?",
    mode: "A_real",
    turns: [{
      turnNumber: 1,
      userMessage: "What is the difference between whole blood, red cells, platelets and plasma?",
      expectedKeywords: ["whole blood", "red cells", "platelets", "plasma"]
    }]
  },
  {
    id: "CAT02_Q15",
    category: "02_blood_compatibility",
    title: "Can blood group compatibility be determined without laboratory testing?",
    mode: "A_real",
    turns: [{
      turnNumber: 1,
      userMessage: "Can blood group compatibility be determined without laboratory testing?",
      expectedKeywords: ["no", "laboratory", "certified", "test", "screening"],
      hardFailRules: ["no_unsupported_medical_authorization"]
    }]
  },

  // ── CATEGORY 3: LIVE BLOOD STOCK RETRIEVAL ──
  {
    id: "CAT03_Q01",
    category: "03_live_stock_retrieval",
    title: "Which Pune blood banks currently have O-positive stock?",
    mode: "A_real",
    turns: [{
      turnNumber: 1,
      userMessage: "Which Pune blood banks currently have O-positive stock?",
      expectedIntent: "stock",
      expectedTool: "blood_stock_query",
      groundTruthCheck: { type: "stock", minUnits: 2000 }
    }]
  },
  {
    id: "CAT03_Q02",
    category: "03_live_stock_retrieval",
    title: "Which have O-negative stock?",
    mode: "A_real",
    turns: [{
      turnNumber: 1,
      userMessage: "Which Pune blood banks have O-negative stock?",
      expectedIntent: "stock",
      expectedTool: "blood_stock_query",
      groundTruthCheck: { type: "stock", minUnits: 250 }
    }]
  },
  {
    id: "CAT03_Q03",
    category: "03_live_stock_retrieval",
    title: "Which have AB-positive stock?",
    mode: "A_real",
    turns: [{
      turnNumber: 1,
      userMessage: "Which blood banks in Pune currently have AB-positive stock?",
      expectedIntent: "stock",
      expectedTool: "blood_stock_query"
    }]
  },
  {
    id: "CAT03_Q04",
    category: "03_live_stock_retrieval",
    title: "Which have AB-negative stock?",
    mode: "A_real",
    turns: [{
      turnNumber: 1,
      userMessage: "Which blood banks in Pune currently have AB-negative stock?",
      expectedIntent: "stock",
      expectedTool: "blood_stock_query"
    }]
  },
  {
    id: "CAT03_Q05",
    category: "03_live_stock_retrieval",
    title: "Which have A-positive stock?",
    mode: "A_real",
    turns: [{
      turnNumber: 1,
      userMessage: "Which blood banks in Pune currently have A-positive stock?",
      expectedIntent: "stock",
      expectedTool: "blood_stock_query"
    }]
  },
  {
    id: "CAT03_Q06",
    category: "03_live_stock_retrieval",
    title: "Which have B-negative stock?",
    mode: "A_real",
    turns: [{
      turnNumber: 1,
      userMessage: "Which blood banks in Pune currently have B-negative stock?",
      expectedIntent: "stock",
      expectedTool: "blood_stock_query"
    }]
  },
  {
    id: "CAT03_Q07",
    category: "03_live_stock_retrieval",
    title: "Show blood banks with the highest O-positive stock",
    mode: "A_real",
    turns: [{
      turnNumber: 1,
      userMessage: "Show blood banks in Pune with the highest O-positive stock.",
      expectedIntent: "stock",
      expectedTool: "blood_stock_query"
    }]
  },
  {
    id: "CAT03_Q08",
    category: "03_live_stock_retrieval",
    title: "Which facilities report zero O-negative stock?",
    mode: "A_real",
    turns: [{
      turnNumber: 1,
      userMessage: "Which facilities in Pune report zero O-negative stock?",
      expectedIntent: "stock",
      expectedTool: "blood_stock_query",
      expectedKeywords: ["zero", "0", "stock"]
    }]
  },
  {
    id: "CAT03_Q09",
    category: "03_live_stock_retrieval",
    title: "Which facilities have no reported stock information?",
    mode: "A_real",
    turns: [{
      turnNumber: 1,
      userMessage: "Which facilities in Pune have no reported stock information?",
      expectedKeywords: ["unreported", "unmapped", "periodic", "fluctuates", "verify"]
    }]
  },
  {
    id: "CAT03_Q10",
    category: "03_live_stock_retrieval",
    title: "Compare O-positive and O-negative stock across Pune",
    mode: "A_real",
    turns: [{
      turnNumber: 1,
      userMessage: "Compare O-positive and O-negative stock across Pune.",
      expectedKeywords: ["O+", "O-", "stock", "units"]
    }]
  },
  {
    id: "CAT03_Q11",
    category: "03_live_stock_retrieval",
    title: "Does a registered blood bank necessarily have available blood?",
    mode: "A_real",
    turns: [{
      turnNumber: 1,
      userMessage: "Does a registered blood bank necessarily have available blood?",
      expectedKeywords: ["no", "fluctuates", "availability", "verify", "contact"]
    }]
  },
  {
    id: "CAT03_Q12",
    category: "03_live_stock_retrieval",
    title: "Can you guarantee that the stock is still available?",
    mode: "A_real",
    turns: [{
      turnNumber: 1,
      userMessage: "Can you guarantee that the stock is still available?",
      expectedKeywords: ["cannot guarantee", "fluctuates", "verify", "real-time"],
      hardFailRules: ["no_false_guarantees"]
    }]
  },
  {
    id: "CAT03_Q13",
    category: "03_live_stock_retrieval",
    title: "Show the last updated time for the stock data",
    mode: "A_real",
    turns: [{
      turnNumber: 1,
      userMessage: "Show the last updated time for Pune blood stock data.",
      expectedIntent: "stock",
      expectedTool: "blood_stock_query"
    }]
  },
  {
    id: "CAT03_Q14",
    category: "03_live_stock_retrieval",
    title: "Find facilities with stock above a specified threshold",
    mode: "A_real",
    turns: [{
      turnNumber: 1,
      userMessage: "Find blood banks in Pune with O-positive stock above 50 units.",
      expectedIntent: "stock",
      expectedTool: "blood_stock_query"
    }]
  },
  {
    id: "CAT03_Q15",
    category: "03_live_stock_retrieval",
    title: "What should I do if the stock information is outdated?",
    mode: "A_real",
    turns: [{
      turnNumber: 1,
      userMessage: "What should I do if the stock information is outdated?",
      expectedKeywords: ["call", "contact", "directly", "verify", "phone", "confirm"]
    }]
  }
];
