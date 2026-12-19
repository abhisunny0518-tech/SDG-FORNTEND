/* SDG Knowledge Hub - shared reference data (states/UTs, SDG goals, sectors) */

const STATES = [
  "Andaman and Nicobar Islands", "Andhra Pradesh", "Arunachal Pradesh", "Assam",
  "Bihar", "Chandigarh", "Chhattisgarh", "Dadra and Nagar Haveli and Daman and Diu",
  "Delhi", "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jammu and Kashmir",
  "Jharkhand", "Karnataka", "Kerala", "Ladakh", "Lakshadweep", "Madhya Pradesh",
  "Maharashtra", "Manipur", "Meghalaya", "Mizoram", "Nagaland", "Odisha",
  "Puducherry", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana",
  "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal"
];

const SDGS = [
  { id: 1,  name: "No Poverty",                   color: "#E5243B" },
  { id: 2,  name: "Zero Hunger",                  color: "#DDA63A" },
  { id: 3,  name: "Good Health and Well-being",   color: "#4C9F38" },
  { id: 4,  name: "Quality Education",            color: "#C5192D" },
  { id: 5,  name: "Gender Equality",              color: "#FF3A21" },
  { id: 6,  name: "Clean Water and Sanitation",   color: "#26BDE2" },
  { id: 7,  name: "Affordable and Clean Energy",  color: "#FCC30B" },
  { id: 8,  name: "Decent Work and Economic Growth", color: "#A21942" },
  { id: 9,  name: "Industry, Innovation and Infrastructure", color: "#FD6925" },
  { id: 10, name: "Reduced Inequalities",         color: "#DD1367" },
  { id: 11, name: "Sustainable Cities and Communities", color: "#FD9D24" },
  { id: 12, name: "Responsible Consumption and Production", color: "#BF8B2E" },
  { id: 13, name: "Climate Action",               color: "#3F7E44" },
  { id: 14, name: "Life Below Water",             color: "#0A97D9" },
  { id: 15, name: "Life on Land",                 color: "#56C02B" },
  { id: 16, name: "Peace, Justice and Strong Institutions", color: "#00689D" },
  { id: 17, name: "Partnerships for the Goals",   color: "#19486A" }
];

const SECTORS = [
  "Agriculture", "Education", "Health", "Environment", "Energy", "Water",
  "Employment", "Housing", "Sanitation", "Transport", "Digital Governance",
  "Women & Child Development", "Rural Development", "Urban Development",
  "Financial Inclusion", "Food & Nutrition", "Disaster Management",
  "Biodiversity", "Waste Management", "Livelihood"
];

const STATUSES = ["draft", "pending", "approved", "published", "rejected"];

const ROLES = ["admin", "contributor", "user"];

/* Map svg id -> full state name (matches @svg-maps/india ids) */
const STATE_IDS = {
  "an": "Andaman and Nicobar Islands", "ap": "Andhra Pradesh", "ar": "Arunachal Pradesh",
  "as": "Assam", "br": "Bihar", "ch": "Chandigarh", "ct": "Chhattisgarh",
  "dn": "Dadra and Nagar Haveli and Daman and Diu", "dd": "Dadra and Nagar Haveli and Daman and Diu",
  "dl": "Delhi", "ga": "Goa", "gj": "Gujarat", "hr": "Haryana", "hp": "Himachal Pradesh",
  "jk": "Jammu and Kashmir", "jh": "Jharkhand", "ka": "Karnataka", "kl": "Kerala",
  "ld": "Ladakh", "lw": "Lakshadweep", "mp": "Madhya Pradesh", "mh": "Maharashtra",
  "mn": "Manipur", "ml": "Meghalaya", "mz": "Mizoram", "nl": "Nagaland", "or": "Odisha",
  "py": "Puducherry", "pb": "Punjab", "rj": "Rajasthan", "sk": "Sikkim",
  "tn": "Tamil Nadu", "tg": "Telangana", "tr": "Tripura", "up": "Uttar Pradesh",
  "ut": "Uttarakhand", "wb": "West Bengal"
};

module.exports = { STATES, SDGS, SECTORS, STATUSES, ROLES, STATE_IDS };
