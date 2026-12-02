type TranslationMap = {
  [key: string]: { en: string; ta: string };
};

export const translations: TranslationMap = {
  // Brand & Top Header
  brandName: { en: 'Sri Amman Supermarket', ta: 'ஸ்ரீ அம்மன் சூப்பர்மார்க்கெட்' },
  tagline: { en: 'Your Neighbourhood Grocery, Now Online', ta: 'உங்கள் பக்கத்து மளிகை, இப்போது ஆன்லைனில்' },
  locationDeliverTo: { en: 'Deliver to:', ta: 'டெலிவரி:' },
  changeLocation: { en: 'Change Location', ta: 'இருப்பிடம் மாற்று' },
  deliveringWithin: { en: 'Delivering within 5 km radius in Madurai', ta: 'மதுரையில் 5 கி.மீ. சுற்றளவில் விரைவு டெலிவரி' },
  freeDelivery: { en: 'Free delivery on orders of ₹299 or more after discounts', ta: 'தள்ளுபடிக்குப் பின் ₹299 முதல் இலவச டெலிவரி' },
  storeHours: { en: 'Open Daily: 7:30 AM – 10:00 PM', ta: 'தினசரி: காலை 7:30 – இரவு 10:00' },
  helpline: { en: 'Help: +91 98765 43210', ta: 'உதவி எண்: +91 98765 43210' },

  // Navigation Links
  home: { en: 'Home', ta: 'முகப்பு' },
  allProducts: { en: 'All Products', ta: 'அனைத்து பொருட்கள்' },
  monthlyList: { en: 'Monthly List', ta: 'மாத மளிகை பட்டியல்' },
  dealsOfDay: { en: 'Deals of the Day', ta: 'இன்றைய அதிரடி சலுகைகள்' },
  trackOrder: { en: 'Track Order', ta: 'ஆர்டர் நிலை' },
  categories: { en: 'Categories', ta: 'வகைகள்' },
  cart: { en: 'Cart', ta: 'கூடை' },
  reorderMonthly: { en: 'Reorder Monthly List', ta: 'மாதாந்திர மளிகை பட்டியல்' },
  login: { en: 'Sign In', ta: 'உள்நுழைவு' },
  logout: { en: 'Sign Out', ta: 'வெளியேறு' },

  // Search
  searchPlaceholder: { en: 'Search rice, dals, oils, fresh veggies, snacks...', ta: 'அரிசி, பருப்பு, எண்ணெய், காய்கறி, பொருட்கள் தேடுங்கள்...' },
  searchResultsFor: { en: 'Search results for', ta: 'தேடல் முடிவுகள்:' },
  clearSearch: { en: 'Clear', ta: 'அழி' },

  // Hero Section
  heroBadge: { en: 'Your Trusted Neighbourhood Store', ta: 'மதுரையின் நம்பகமான பக்கத்து கடை' },
  heroTitle: { en: 'Fresh from Counter to Your Doorstep', ta: 'கவுண்டரிலிருந்து நேரடியாக உங்கள் வாசலுக்கு' },
  heroSubtitle: {
    en: 'Trusted by 10,000+ Madurai families for over 15 years. Pure quality, wholesale price, delivered fresh in 20 minutes.',
    ta: '15+ ஆண்டுகளாக 10,000+ மதுரை குடும்பங்களின் நம்பிக்கை. தூய தரம், நியாயமான மொத்த விலை, 20 நிமிடத்தில் புதிய டெலிவரி.'
  },
  shopNow: { en: 'Shop Groceries Now', ta: 'இப்போது மளிகை வாங்குங்கள்' },
  monthlyListBtn: { en: 'Kudumba Monthly Bundle (Save Big)', ta: 'குடும்ப மாத மளிகை தொகுப்பு (அதிக சேமிப்பு)' },
  expressBadgeTitle: { en: 'Madurai Express Delivery', ta: 'மதுரை எக்ஸ்பிரஸ் டெலிவரி' },
  expressBadgeDesc: { en: 'Fresh Farm Produce, Dals & Spices in 20 Min', ta: 'பண்ணை காய்கறிகள், பருப்பு & மளிகை 20 நிமிடத்தில்' },
  happyFamilies: { en: '10,000+ Happy Families', ta: '10,000+ திருப்தியான குடும்பங்கள்' },
  servingYears: { en: 'Serving Madurai with pride for 15+ years', ta: '15+ ஆண்டுகளாக மதுரையில் தரமான சேவை' },

  // Trust Badges
  farmFresh: { en: 'Farm Fresh Direct', ta: 'நேரடி பண்ணை புதியது' },
  farmFreshDesc: { en: 'Daily morning fresh farm arrivals', ta: 'தினசரி காலை புதிய வரத்து' },
  delivery30: { en: '20-Min Local Delivery', ta: '20 நிமிட விரைவு டெலிவரி' },
  delivery30Desc: { en: 'Direct by our store riders', ta: 'கடை ஊழியர்கள் மூலம் உடனடி டெலிவரி' },
  cashUpi: { en: 'Cash / UPI on Delivery', ta: 'கேஷ் / UPI டெலிவரியில்' },
  cashUpiDesc: { en: 'Pay after checking items', ta: 'பொருட்களை சரிபார்த்து பணம் செலுத்தலாம்' },
  easyReturn: { en: 'Doorstep Counter Replacement', ta: 'எளிய வாசல்படி மாற்றம்' },
  easyReturnDesc: { en: '100% money back or instant exchange', ta: 'உடனடி மாற்று அல்லது பணம் திரும்ப' },

  // Category Grid
  storeAisles: { en: 'Store Aisles', ta: 'கடை பிரிவுகள்' },
  shopByCategory: { en: 'Shop by Category', ta: 'வகைவாரியாக மளிகை தேடுங்கள்' },
  categoryExploreDesc: { en: 'Explore our complete kitchen pantry range', ta: 'சமையலறைக்கு தேவையான அனைத்தும் ஒரே இடத்தில்' },
  viewAll: { en: 'View All', ta: 'அனைத்தும் காண்க' },

  // Category Names
  catRiceGrains: { en: 'Rice & Grains', ta: 'அரிசி & தானியங்கள்' },
  catDalsPulses: { en: 'Dals & Pulses', ta: 'பருப்பு & பயறு வகைகள்' },
  catOilsGhee: { en: 'Cooking Oils & Ghee', ta: 'சமையல் எண்ணெய் & நெய்' },
  catDairyEggs: { en: 'Dairy & Eggs', ta: 'பால் & முட்டை' },
  catVegetablesFruits: { en: 'Fresh Vegetables & Fruits', ta: 'புதிய காய்கறி & பழங்கள்' },
  catSnacksBiscuits: { en: 'Snacks & Biscuits', ta: 'சிற்றுண்டி & பிஸ்கட்' },
  catBeverages: { en: 'Beverages', ta: 'காபி, டீ & பானங்கள்' },
  catHouseholdPooja: { en: 'Household & Pooja', ta: 'பூஜை & வீட்டு உபயோகம்' },

  // Promo Banners
  limitedOffer: { en: 'Limited Time Deal', ta: 'சிறப்பு நேர சலுகை' },
  weekendSaver: { en: 'Weekend Super Saver', ta: 'வார இறுதி சூப்பர் சேவர்' },
  upTo30Off: { en: 'Up to 30% Off on Kitchen Essentials', ta: 'அத்தியாவசிய மளிகைக்கு 30% வரை தள்ளுபடி' },
  expressRider: { en: 'Express Store Delivery', ta: 'விரைவு ஸ்டோர் டெலிவரி' },
  delivery30Min: { en: 'Doorstep Delivery in 20 Minutes', ta: '20 நிமிடத்தில் வீட்டு வாசல் டெலிவரி' },
  byOurRiders: { en: 'Safe packaging by our dedicated store staff', ta: 'எங்கள் ஊழியர்கள் மூலம் பாதுகாப்பான பேக்கிங்' },

  // Featured & Deals
  dealOfDay: { en: 'Deals of the Day', ta: 'இன்றைய சிறப்பு சலுகைகள்' },
  dealSubtitle: { en: 'Maximum savings on everyday kitchen staples', ta: 'தினசரி சமையல் பொருட்களுக்கு கூடுதல் சேமிப்பு' },
  viewAllDeals: { en: 'View All Deals', ta: 'அனைத்து சலுகைகளையும் பார்' },
  inStock: { en: 'In Stock at Counter', ta: 'கவுண்டரில் உள்ளது' },
  addToCart: { en: 'Add to Cart', ta: 'கூடையில் சேர்' },
  added: { en: 'Added', ta: 'சேர்க்கப்பட்டது' },
  off: { en: 'OFF', ta: 'தள்ளுபடி' },

  // Why Choose Us Section
  whyTitle: { en: 'Why Madurai Trusts Sri Amman Supermarket', ta: 'மதுரை மக்கள் ஸ்ரீ அம்மன் சூப்பர்மார்க்கெட்டை நம்பக் காரணம்' },
  whySubtitle: { en: 'We combine traditional neighbourhood care with modern 20-minute delivery speed.', ta: 'பழைய பக்கத்து கடையின் அன்பும், புதிய 20 நிமிட அதிவிரைவு டெலிவரியும்.' },
  why1Title: { en: 'Counter Fresh & Hand-Inspected', ta: 'கைதேர்ந்த தரமான பொருட்கள்' },
  why1Desc: { en: 'Every grain, dal and vegetable is handpicked daily to ensure zero dust, zero stones, and pure freshness.', ta: 'தூசிகள், கற்கள் இன்றி தூய்மையான அரிசி, பருப்பு மற்றும் காய்கறிகள் மட்டுமே விநியோகிக்கப்படுகிறது.' },
  why2Title: { en: 'Honest Wholesale MRP Savings', ta: 'நேர்மையான மொத்த விலை சேமிப்பு' },
  why2Desc: { en: 'No inflated app markups. You pay exactly the genuine counter price you get inside our local retail store.', ta: 'ஆப் கூடுதல் கட்டணங்கள் இல்லை. கடையில் கிடைக்கும் அதே நியாயமான விலையில் வாங்கலாம்.' },
  why3Title: { en: 'Own Friendly Store Riders', ta: 'எங்கள் கடை டெலிவரி ஊழியர்கள்' },
  why3Desc: { en: 'Delivered respectfully by our permanent store staff who know your streets and respect your timings.', ta: 'உங்கள் பகுதிகளை நன்கு அறிந்த எங்கள் கடை ஊழியர்கள் பாதுகாப்பாக கொண்டு வந்து சேர்ப்பார்கள்.' },
  why4Title: { en: '1-Click Kudumba Monthly Basket', ta: '1-கிளிக் குடும்ப மாத மளிகை' },
  why4Desc: { en: 'Order your complete family monthly groceries in seconds with pre-selected bundle savings of ₹400+.', ta: 'மாதாந்திர குடும்ப மளிகையை ஒரே கிளிக்கில் ஆர்டர் செய்து ₹400 வரை மிச்சப்படுத்தலாம்.' },

  // Customer Reviews
  reviewsTitle: { en: 'Loved by Local Families', ta: 'குடும்பங்களின் உண்மையான கருத்துகள்' },
  reviewsSubtitle: { en: 'Real reviews from verified residents of Madurai neighbourhoods', ta: 'மதுரை பகுதி மக்களின் உண்மையான அனுபவங்கள்' },
  rev1Name: { en: 'S. Meenakshi Sundaram', ta: 'எஸ். மீனாட்சி சுந்தரம்' },
  rev1Loc: { en: 'K.K. Nagar, Madurai', ta: 'கே.கே. நகர், மதுரை' },
  rev1Text: {
    en: 'Best grocery store in Madurai. Idli rice and Udhaiyam toor dal are always top quality. Delivery arrives in 20 minutes neat, clean, and fresh!',
    ta: 'மதுரையில் சிறந்த மளிகை கடை. இட்லி அரிசியும், உதயம் துவரம் பருப்பும் அருமையான தரம். 20 நிமிடத்தில் நேர்த்தியாக வீடு தேடி வந்தது!'
  },
  rev2Name: { en: 'V. Lakshmi Narayanan', ta: 'வி. லட்சுமி நாராயணன்' },
  rev2Loc: { en: 'Anna Nagar, Madurai', ta: 'அண்ணா நகர், மதுரை' },
  rev2Text: {
    en: 'The monthly Kudumba provision list saved me so much time and ₹520 compared to other apps. Highly recommend!',
    ta: 'மாதாந்திர குடும்ப மளிகை பட்டியல் என் நேரத்தை மிச்சப்படுத்தியதுடன் ₹520 பணத்தையும் சேமித்து தந்தது. மிகவும் பயனுள்ளது!'
  },
  rev3Name: { en: 'R. Balamurugan', ta: 'ஆர். பாலமுருகன்' },
  rev3Loc: { en: 'Simmakkal, Madurai', ta: 'சிம்மக்கல், மதுரை' },
  rev3Text: {
    en: 'Genuine local store counter rates, polite delivery rider, and clean packaging. The Tamil language toggle is very helpful for my mother.',
    ta: 'உண்மையான கடை விலை, மரியாதையான டெலிவரி ஊழியர் மற்றும் நேர்த்தியான பேக்கிங். தமிழ் மொழியில் பார்ப்பது என் தாயாருக்கு மிகவும் சுலபமாக உள்ளது.'
  },

  // Products Page
  filters: { en: 'Filters', ta: 'வடிகட்டி' },
  filterByCategory: { en: 'Filter by Category', ta: 'வகைவாரியாக வடிகட்டு' },
  all: { en: 'All Items', ta: 'அனைத்து பொருட்கள்' },
  sortBy: { en: 'Sort by', ta: 'வரிசைப்படுத்து' },
  popularity: { en: 'Popularity', ta: 'அதிகம் வாங்கப்பட்டவை' },
  priceLowHigh: { en: 'Price: Low to High', ta: 'விலை: குறைவு முதல் அதிகம் வரை' },
  priceHighLow: { en: 'Price: High to Low', ta: 'விலை: அதிகம் முதல் குறைவு வரை' },
  discountPercent: { en: 'Highest Discount %', ta: 'அதிக தள்ளுபடி %' },
  priceRange: { en: 'Price Range', ta: 'விலை வரம்பு' },
  under50: { en: 'Under ₹50', ta: '₹50-க்கு கீழ்' },
  range50to150: { en: '₹50 to ₹150', ta: '₹50 முதல் ₹150 வரை' },
  range150to500: { en: '₹150 to ₹500', ta: '₹150 முதல் ₹500 வரை' },
  above500: { en: 'Above ₹500', ta: '₹500-க்கு மேல்' },
  inStockOnly: { en: 'In Stock Only', ta: 'இருப்பில் உள்ளவை மட்டும்' },
  discountsOnly: { en: 'Discounts Only', ta: 'தள்ளுபடி மட்டும்' },
  resetFilters: { en: 'Reset All Filters', ta: 'வடிகட்டிகளை நீக்கு' },
  showingProducts: { en: 'Showing', ta: 'காட்டப்படுவது' },
  items: { en: 'items', ta: 'பொருட்கள்' },
  noProductsMatch: { en: 'No products found matching your criteria', ta: 'உங்கள் தேர்வுக்கு பொருட்கள் எதுவும் கிடைக்கவில்லை' },
  trySearchingAnother: { en: 'Try resetting filters or search for another grocery staple', ta: 'வடிகட்டிகளை நீக்கவோ அல்லது வேறு பொருளை தேடவோ முயற்சிக்கவும்' },

  // Product Detail Page
  backToProducts: { en: 'Back to Products', ta: 'மளிகைப் பட்டியலுக்கு திரும்பு' },
  selectPackSize: { en: 'Select Pack Size:', ta: 'அளவு பேக் தேர்வு செய்:' },
  savingsCallout: { en: 'You save ₹{amount} on this pack!', ta: 'இந்த பேக்கில் நீங்கள் ₹{amount} சேமிக்கிறீர்கள்!' },
  frequentlyBought: { en: 'Frequently Bought Together', ta: 'அடிக்கடி ஒன்றாக வாங்கப்படுபவை' },
  productDetailsTitle: { en: 'Product Highlights & Quality Guarantee', ta: 'பொருளின் சிறப்புகள் & தர உத்தரவாதம்' },
  guaranteeDesc: {
    en: '100% genuine counter quality from Sri Amman Supermarket. Hygienically cleaned, packed, and verified before delivery.',
    ta: 'ஸ்ரீ அம்மன் சூப்பர்மார்க்கெட்டின் 100% நேரடி கவுண்டர் தரம். சுகாதாரமாக சுத்தம் செய்யப்பட்டு, பேக் செய்யப்பட்டு அனுப்பப்படுகிறது.'
  },
  shelfLife: { en: 'Best Before: Fresh Stock with 6–12 Months Shelf Life', ta: 'பயன்பாட்டு காலம்: 6–12 மாதங்கள் வரை நீடிக்கும் புதிய இருப்பு' },
  directReturn: { en: '20-Minute Counter Exchange if not satisfied', ta: 'திருப்தி இல்லையெனில் 20 நிமிடத்தில் எளிதான மாற்று' },

  // Monthly List (Kudumba Maligai)
  kudumbaTitle: { en: '1-Click Kudumba Monthly Grocery Bundle', ta: '1-கிளிக் குடும்ப மாத மளிகை தொகுப்பு' },
  kudumbaSubtitle: {
    en: 'Handpicked monthly grocery bundle for South Indian kitchens. Edit quantities, view bulk savings, and add in 1 click.',
    ta: 'தென்னிந்திய சமையலறைக்கு தேவையான அத்தியாவசிய மாதாந்திர மளிகை தொகுப்பு. அளவை மாற்றலாம், ஒரே கிளிக்கில் கூடையில் சேர்க்கலாம்.'
  },
  smartRoutine: { en: 'Smart Kudumba Savings', ta: 'ஸ்மார்ட் குடும்ப சேமிப்பு' },
  familySizeLabel: { en: 'Select Family Size:', ta: 'குடும்ப அளவு தேர்வு செய்:' },
  familySmall: { en: 'Small Family (2-3 Members)', ta: 'சிறிய குடும்பம் (2-3 நபர்கள்)' },
  familyMedium: { en: 'Regular Family (4-5 Members)', ta: 'நடுத்தர குடும்பம் (4-5 நபர்கள்)' },
  familyJoint: { en: 'Joint Family (6+ Members)', ta: 'கூட்டு குடும்பம் (6+ நபர்கள்)' },
  selectAll: { en: 'Select All', ta: 'அனைத்தையும் தேர்ந்தெடு' },
  deselectAll: { en: 'Deselect All', ta: 'அனைத்தையும் நீக்கு' },
  selectedItems: { en: 'Selected Items', ta: 'தேர்ந்தெடுத்த பொருட்கள்' },
  marketMrp: { en: 'Market MRP', ta: 'சந்தை MRP' },
  ourPrice: { en: 'Sri Amman Super Price', ta: 'ஸ்ரீ அம்மன் சிறப்பு விலை' },
  youSave: { en: 'You Save', ta: 'உங்கள் சேமிப்பு' },
  addEntireList: { en: 'ADD ENTIRE MONTHLY LIST TO CART', ta: 'முழு மாத மளிகையையும் கூடையில் சேர்' },
  monthlyListAdded: { en: 'Entire monthly grocery list added to cart!', ta: 'முழு குடும்ப மாத மளிகையும் கூடையில் சேர்க்கப்பட்டது!' },

  // Cart & Drawer
  myCart: { en: 'Shopping Cart', ta: 'ஷாப்பிங் கூடை' },
  viewCart: { en: 'View Cart', ta: 'கூடையைப் பார்' },
  cartEmpty: { en: 'Your cart is empty', ta: 'உங்கள் கூடை காலியாக உள்ளது' },
  cartEmptyDesc: { en: 'Add fresh groceries from our store to get 20-min delivery!', ta: '20 நிமிட டெலிவரி பெற எங்கள் கடையின் புதிய மளிகைகளை சேர்க்கவும்!' },
  addMoreForFree: { en: 'Add ₹{amount} more for FREE Delivery', ta: 'இலவச டெலிவரிக்கு இன்னும் ₹{amount} சேர்க்கவும்' },
  freeDeliveryUnlocked: { en: 'Free Delivery Unlocked!', ta: 'இலவச டெலிவரி சலுகை கிடைத்தது!' },
  itemTotal: { en: 'Item Total (Market MRP)', ta: 'பொருட்கள் மொத்தம் (MRP)' },
  productDiscount: { en: 'Counter Discount Savings', ta: 'கவுண்டர் தள்ளுபடி சேமிப்பு' },
  deliveryFee: { en: 'Delivery Charges', ta: 'டெலிவரி கட்டணம்' },
  free: { en: 'FREE', ta: 'இலவசம்' },
  grandTotal: { en: 'Grand Total Amount', ta: 'மொத்த பில் தொகை' },
  saved: { en: 'Saved', ta: 'சேமிப்பு' },
  proceedCheckout: { en: 'Proceed to Checkout', ta: 'ஆர்டர் செய்ய தொடரவும்' },
  billDetails: { en: 'Bill Details', ta: 'பில் விவரங்கள்' },
  promoCode: { en: 'Apply Promo Coupon', ta: 'கூப்பன் தள்ளுபடி குறியீடு' },
  apply: { en: 'Apply', ta: 'பயன்படுத்து' },
  couponApplied: { en: 'Coupon applied! Extra ₹{amount} saved.', ta: 'கூப்பன் சேர்க்கப்பட்டது! கூடுதல் ₹{amount} சேமிப்பு.' },
  impulseAddTitle: { en: 'Frequently Added Kitchen Essentials', ta: 'அடிக்கடி சேர்க்கப்படும் அத்தியாவசியங்கள்' },

  // Checkout Page
  checkout: { en: 'Express Checkout', ta: 'விரைவு ஆர்டர் பதிவு' },
  step1Title: { en: 'Step 1: Mobile Phone Verification', ta: 'படி 1: மொபைல் எண் சரிபார்ப்பு' },
  step2Title: { en: 'Step 2: Madurai Delivery Address', ta: 'படி 2: மதுரை டெலிவரி முகவரி' },
  step3Title: { en: 'Step 3: Payment Method & Slot', ta: 'படி 3: கட்டணம் & டெலிவரி நேரம்' },
  enterMobile: { en: 'Enter your 10-digit WhatsApp/Mobile number', ta: 'உங்கள் 10 இலக்க மொபைல் எண்ணை உள்ளிடவும்' },
  sendOtp: { en: 'Send OTP', ta: 'OTP அனுப்பு' },
  phoneVerified: { en: 'Mobile Phone Verified', ta: 'மொபைல் எண் சரிபார்க்கப்பட்டது' },
  enterOtpTitle: { en: 'Enter 4-digit verification code', ta: '4 இலக்க OTP குறியீட்டை உள்ளிடவும்' },
  verifying: { en: 'Verifying code...', ta: 'சரிபார்க்கப்படுகிறது...' },
  autoDetect: { en: 'Auto-Detect Current Madurai Location', ta: 'தற்போதைய மதுரை இருப்பிடத்தை கண்டறி' },
  addressVerified: { en: 'Address is 1.8 km away — Inside 20-Min Express Zone', ta: 'முகவரி 1.8 கி.மீ. தொலைவு — 20-நிமிட விரைவு மண்டலத்தில் உள்ளது' },
  houseNo: { en: 'House / Door No & Apartment Name *', ta: 'வீட்டு எண் / பிளாட் பெயர் *' },
  street: { en: 'Street & Area in Madurai *', ta: 'தெரு & பகுதி (மதுரை) *' },
  landmark: { en: 'Prominent Landmark (Temple, School, Bus Stop)', ta: 'அடையாளம் (கோவில், பள்ளி, பேருந்து நிறுத்தம்)' },
  deliverySlot: { en: 'Delivery Slot Preference', ta: 'டெலிவரி நேர விருப்பம்' },
  slotExpress: { en: 'Instant Express (~20 Mins)', ta: 'உடனடி விரைவு டெலிவரி (~20 நிமிடம்)' },
  slotEvening: { en: 'Today Evening (6:00 PM – 8:00 PM)', ta: 'இன்று மாலை (6:00 – 8:00 மணி)' },
  slotMorning: { en: 'Tomorrow Morning (8:00 AM – 10:00 AM)', ta: 'நாளை காலை (8:00 – 10:00 மணி)' },
  payOnline: { en: 'Pay Online via UPI (GPay / PhonePe / Paytm / Card)', ta: 'UPI / ஆன்லைன் கட்டணம் (GPay, PhonePe, Paytm, கார்டு)' },
  zeroFee: { en: '₹0 Gateway Fee • Instant Confirmation', ta: '₹0 கட்டணம் • உடனடி உறுதிப்படுத்தல்' },
  cashOnDelivery: { en: 'Cash or Scan Rider UPI QR on Delivery (COD)', ta: 'டெலிவரியில் ரொக்கம் அல்லது ரைடரின் UPI QR ஸ்கேன் (COD)' },
  codDesc: { en: 'Inspect items at your doorstep before paying', ta: 'பொருட்களை சரிபார்த்த பிறகு பணம் கொடுக்கலாம்' },
  confirmOrder: { en: 'Confirm & Place Order', ta: 'ஆர்டரை உறுதி செய்து பதிவு செய்' },
  continueBtn: { en: 'Continue to Next Step', ta: 'அடுத்த படிக்கு தொடரவும்' },
  backBtn: { en: 'Back', ta: 'பின் செல்' },

  // Orders Page (Tracking)
  orderConfirmed: { en: 'Order Confirmed & Being Prepared!', ta: 'ஆர்டர் உறுதி செய்யப்பட்டு தயாராகிறது!' },
  reachingDoorstep: { en: 'Reaching your doorstep in ~20 Minutes', ta: 'உங்கள் வாசலுக்கு ~20 நிமிடத்தில் வந்து சேரும்' },
  orderPlaced: { en: 'Order Placed', ta: 'ஆர்டர் பதிவானது' },
  acceptedByCounter: { en: 'Accepted by Counter', ta: 'கவுண்டரில் ஏற்கப்பட்டது' },
  packingItems: { en: 'Packing Fresh Items', ta: 'பொருட்கள் பேக் செய்யப்படுகிறது' },
  outForDelivery: { en: 'Out for Delivery with Rider', ta: 'டெலிவரிக்கு புறப்பட்டது' },
  delivered: { en: 'Delivered at Doorstep', ta: 'வெற்றிகரமாக டெலிவரி செய்யப்பட்டது' },
  demoAdvance: { en: '[Demo] Advance Order Status', ta: '[டெமோ] ஆர்டர் நிலை மாற்று' },
  restartDemo: { en: 'Restart Status Demo', ta: 'டெமோவை மீண்டும் தொடங்கு' },
  deliveryBoy: { en: 'Ramesh — Senior Store Delivery Partner', ta: 'ரமேஷ் — கடை டெலிவரி பார்ட்னர்' },
  riderVehicle: { en: 'Hero Splendor Plus • TN-58-AB-1234', ta: 'ஹீரோ ஸ்பிளெண்டர் பிளஸ் • TN-58-AB-1234' },
  callStore: { en: 'Call Rider / Store', ta: 'ரைடர் / கடையை அழைக்க' },
  viewBill: { en: 'View & Print Thermal Bill Receipt', ta: 'பில் ரசீதை பார் / அச்சிடு' },
  billReceipt: { en: 'Sri Amman Supermarket Bill Receipt', ta: 'ஸ்ரீ அம்மன் சூப்பர்மார்க்கெட் பில் ரசீது' },
  thankYouMessage: { en: 'Thank you for shopping with Sri Amman! Visit again.', ta: 'ஸ்ரீ அம்மனில் வாங்கியதற்கு நன்றி! மீண்டும் வருக.' },
  noOrdersYet: { en: 'No active orders placed yet', ta: 'இன்னும் எந்த ஆர்டரும் பதிவு செய்யப்படவில்லை' },
  orderHistory: { en: 'Recent Orders', ta: 'சமீபத்திய ஆர்டர்கள்' },

  // Location Modal
  selectDeliveryArea: { en: 'Select Your Delivery Area in Madurai', ta: 'மதுரையில் உங்கள் டெலிவரி பகுதியை தேர்வு செய்யவும்' },
  locationSubtitle: { en: 'We deliver fresh provisions across all major Madurai localities within 20 minutes', ta: 'அனைத்து முக்கிய மதுரை பகுதிகளிலும் 20 நிமிடத்தில் புதிய மளிகை டெலிவரி செய்கிறோம்' },
  approxDistance: { en: 'Distance from Store Counter', ta: 'கடையிலிருந்து தோராய தூரம்' },
  deliveryTimeEst: { en: 'Estimated Delivery Time', ta: 'எதிர்பார்க்கப்படும் டெலிவரி நேரம்' },
  confirmLocation: { en: 'Confirm Location', ta: 'இருப்பிடத்தை உறுதி செய்' },

  // Toast Messages
  addedToCart: { en: 'Added to cart successfully', ta: 'கூடையில் வெற்றிகரமாக சேர்க்கப்பட்டது' },
  orderPlacedToast: { en: 'Order placed successfully! Reaching in 20 mins.', ta: 'ஆர்டர் பதிவானது! 20 நிமிடத்தில் உங்கள் வாசலில்.' },

  // Footer
  footerTagline: { en: 'Your Trusted Neighbourhood Grocery Store in Madurai', ta: 'மதுரையின் உங்கள் நம்பகமான பக்கத்து மளிகை கடை' },
  footerAddress: { en: '123, Main Road, Near Meenakshi Temple, Madurai - 625001', ta: '123, மெயின் ரோடு, மீனாட்சி அம்மன் கோவில் அருகில், மதுரை - 625001' },
  quickLinks: { en: 'Quick Navigation', ta: 'விரைவு இணைப்புகள்' },
  customerCare: { en: 'Customer Care & Store', ta: 'வாடிக்கையாளர் உதவி & கடை' },
  allRights: { en: 'All Rights Reserved. Proudly serving Madurai households.', ta: 'அனைத்து உரிமைகளும் பாதுகாக்கப்பட்டவை. மதுரை குடும்பங்களின் பெருமைமிகு சேவை.' },

  // Blinkit & Zepto Quick-Commerce Specific
  etaTwentyMins: { en: '20 minutes', ta: '20 நிமிடங்கள்' },
  homeLocationDesc: { en: 'HOME - Within 5km of Sri Amman Supermarket', ta: 'வீடு - ஸ்ரீ அம்மன் கடை 5 கி.மீ. சுற்றளவிற்குள்' },
  quickSearchPlaceholder: { en: 'Search "Ponni Rice, Aavin Milk, Gold Winner..."', ta: 'தேடுங்கள் "பொன்னி அரிசி, ஆவின் பால், கோல்ட் வின்னர்..."' },
  quickMonthlyList: { en: 'Monthly List', ta: 'மாத மளிகை' },
  superSaverHeadline: { en: 'Sri Amman Super Saver • Up to 30% OFF Daily Essentials', ta: 'ஸ்ரீ அம்மன் சூப்பர் சேவர் • அத்தியாவசிய மளிகைக்கு 30% வரை தள்ளுபடி' },
  monthlyMaligaiBundle: { en: 'Monthly Maligai Bundle', ta: 'மாத மளிகை தொகுப்பு' },
  freshFarmVeggies: { en: 'Fresh Farm Vegetables', ta: 'பண்ணை காய்கறிகள்' },
  upTo25Off: { en: 'Up to 25% Off', ta: '25% வரை தள்ளுபடி' },
  cookingOilsGhee: { en: 'Cooking Oils & Ghee', ta: 'சமையல் எண்ணெய் & நெய்' },
  wholesaleCounterPrice: { en: 'Wholesale Counter Price', ta: 'கவுண்டர் மொத்த விலை' },
  aavinDairyEggs: { en: 'Aavin Dairy & Eggs', ta: 'ஆவின் பால் & முட்டை' },
  morningFreshStock: { en: 'Morning Fresh Stock', ta: 'காலை புதிய வரத்து' },
  poojaFestivalNeeds: { en: 'Pooja & Festival Needs', ta: 'பூஜை & விசேஷ தேவைகள்' },
  agarbattiCamphorMore: { en: 'Agarbatti, Camphor & More', ta: 'அகர்பத்தி, கற்பூரம் மற்றும் பல' },
  reorderLastMonthGroceries: { en: "Reorder Last Month's Groceries in 1 Tap — Save 20 minutes today", ta: 'கடந்த மாத மளிகையை 1 தட்டலில் மீண்டும் ஆர்டர் செய்யுங்கள் — 20 நிமிடம் மிச்சம்' },
  groceryKitchen: { en: 'Grocery & Kitchen', ta: 'மளிகை & சமையலறை' },
  snacksHousehold: { en: 'Snacks & Household', ta: 'சிற்றுண்டி & வீட்டு தேவைகள்' },
  provisions: { en: 'Provisions', ta: 'மளிகை' },
  vegetables: { en: 'Vegetables', ta: 'காய்கறிகள்' },
  dairyMilk: { en: 'Dairy & Milk', ta: 'பால் பொருட்கள்' },
  oilsGhee: { en: 'Oils & Ghee', ta: 'எண்ணெய் & நெய்' },
  snacks: { en: 'Snacks', ta: 'சிற்றுண்டி' },
  freeDeliveryNudge: { en: 'Shop for ₹{diff} more to unlock FREE delivery!', ta: 'இலவச டெலிவரிக்கு மேலும் ₹{diff} ரூபாய்க்கு வாங்குங்கள்!' },
  viewCartPill: { en: 'View Cart', ta: 'கூடையைப் பார்' },
};

export type Lang = 'en' | 'ta';

export function t(key: string, lang: Lang, replacements?: Record<string, string | number>): string {
  const entry = translations[key];
  if (!entry) return key;
  let text = entry[lang] || entry.en;
  if (replacements) {
    Object.entries(replacements).forEach(([k, v]) => {
      text = text.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
    });
  }
  return text;
}
