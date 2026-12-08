import json
import re
from typing import Any, Dict, List, Optional, Tuple
import httpx
from ..config import settings

BRIEF_SYSTEM_PROMPT = """You are BriefReady AI, an expert software requirements analyst.
Analyze the unstructured client project request and output STRICT JSON matching this schema:
{
  "confirmed_requirements": ["string"],
  "unclear_requirements": ["string"],
  "missing_information": ["string"],
  "original_client_quotes": ["exact verbatim sentence from client request"],
  "deliverables_checklist": [{"title": "string", "description": "string", "category": "string"}],
  "questions_for_client": ["string"],
  "suggested_assumptions": ["[UNCONFIRMED] Assumption — Explanation: why assumed and impact if different"],
  "extracted_metadata": {
    "target_platform": "string or Not specified",
    "mentioned_budget": "string or Not specified",
    "mentioned_timeline": "string or Not specified",
    "client_goal_summary": "string or Not specified"
  }
}

CRITICAL RULES:
1. Never invent requirements that the client did not ask for.
2. Never mark missing or unclear details as confirmed.
3. Preserve original client meaning accurately.
4. Strictly separate confirmed requirements, unclear/ambiguous statements, and missing information.
5. original_client_quotes MUST contain exact verbatim sentences copied from the client text.
6. Use "Not specified" whenever metadata (budget, timeline, platform) is not explicitly stated.
7. suggested_assumptions must clearly be marked [UNCONFIRMED] with an explanation, and must NEVER be included in confirmed_requirements or deliverables_checklist.
8. Avoid duplicate items across requirements and questions."""


SUGGESTIONS_SYSTEM_PROMPT = """You are BriefReady AI, a senior SaaS product architect.
Given a project brief, suggest 4 to 6 optional, high-value feature improvements that are NOT already in the confirmed requirements.
Return STRICT JSON:
{
  "suggestions": [
    {
      "title": "string",
      "category": "string",
      "purpose": "string",
      "expected_benefit": "string",
      "estimated_days": integer,
      "estimated_cost": number,
      "suggested_deliverables": [{"title": "string", "description": "string", "category": "Optional Feature"}]
    }
  ]
}
Keep estimates realistic for a small freelance team."""


def _dedupe_str_list(items: List[str]) -> List[str]:
    seen = set()
    out: List[str] = []
    for item in items:
        cleaned = str(item).strip()
        if not cleaned:
            continue
        key = cleaned.lower()
        if key not in seen:
            seen.add(key)
            out.append(cleaned)
    return out


def _format_currency_value(amount: Optional[float], currency: str = "₹") -> str:
    if amount is None:
        return "Not specified"
    num = float(amount)
    if num.is_integer():
        return f"{currency}{int(num):,}"
    return f"{currency}{num:,.2f}"


def _split_exact_sentences(text: str) -> List[str]:
    """Split text into exact verbatim sentences/lines present in the source string."""
    lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
    sentences: List[str] = []
    for ln in lines:
        parts = re.split(r"(?<=[.!?])\s+", ln)
        for p in parts:
            cleaned = p.strip()
            if cleaned and cleaned in text:
                sentences.append(cleaned)
    return _dedupe_str_list(sentences) if sentences else ([text.strip()] if text.strip() else [])


def _verify_quotes(candidate_quotes: List[str], raw_text: str) -> List[str]:
    """Ensure every quote is a verbatim substring of raw_text; fallback to exact sentences."""
    verified = [q.strip() for q in candidate_quotes if isinstance(q, str) and q.strip() and q.strip() in raw_text]
    if verified:
        return _dedupe_str_list(verified)
    return _split_exact_sentences(raw_text)


def _normalize_brief_dict(
    raw: Dict[str, Any],
    raw_text: str,
    db_budget_str: Optional[str] = None,
    db_timeline_str: Optional[str] = None,
) -> Dict[str, Any]:
    """Normalize, deduplicate, and enforce authoritative DB budget/timeline over LLM guesses."""
    meta = raw.get("extracted_metadata") or {}
    deliverables = []
    seen_delivs = set()
    for d in raw.get("deliverables_checklist") or []:
        if isinstance(d, dict) and d.get("title"):
            title = str(d["title"]).strip()
            if title.lower() not in seen_delivs:
                seen_delivs.add(title.lower())
                deliverables.append(
                    {
                        "title": title,
                        "description": str(d.get("description") or "").strip(),
                        "category": str(d.get("category") or "Core").strip(),
                    }
                )
        elif isinstance(d, str) and d.strip():
            title = d.strip()
            if title.lower() not in seen_delivs:
                seen_delivs.add(title.lower())
                deliverables.append({"title": title, "description": "", "category": "Core"})

    assumptions = []
    for a in _dedupe_str_list(raw.get("suggested_assumptions") or []):
        if "[UNCONFIRMED]" not in a.upper():
            assumptions.append(f"[UNCONFIRMED] {a}")
        else:
            assumptions.append(a)

    return {
        "confirmed_requirements": _dedupe_str_list(raw.get("confirmed_requirements") or []),
        "unclear_requirements": _dedupe_str_list(raw.get("unclear_requirements") or []),
        "missing_information": _dedupe_str_list(raw.get("missing_information") or []),
        "original_client_quotes": _verify_quotes(raw.get("original_client_quotes") or [], raw_text),
        "deliverables_checklist": deliverables,
        "questions_for_client": _dedupe_str_list(raw.get("questions_for_client") or []),
        "suggested_assumptions": assumptions,
        "extracted_metadata": {
            "target_platform": str(meta.get("target_platform") or "Not specified").strip() or "Not specified",
            "mentioned_budget": db_budget_str or str(meta.get("mentioned_budget") or "Not specified").strip() or "Not specified",
            "mentioned_timeline": db_timeline_str or str(meta.get("mentioned_timeline") or "Not specified").strip() or "Not specified",
            "client_goal_summary": str(meta.get("client_goal_summary") or "Not specified").strip() or "Not specified",
        },
        "approved_features": [],
    }


async def _call_openai_json(system_prompt: str, user_prompt: str) -> Tuple[Dict[str, Any], str]:
    """Call OpenAI-compatible chat completions API requesting JSON output."""
    url = f"{settings.openai_base_url.rstrip('/')}/chat/completions"
    headers = {
        "Authorization": f"Bearer {settings.openai_api_key}",
        "Content-Type": "application/json",
    }
    payload = {
        "model": settings.openai_model,
        "temperature": 0.1,
        "response_format": {"type": "json_object"},
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
    }
    async with httpx.AsyncClient(timeout=45.0) as client:
        resp = await client.post(url, headers=headers, json=payload)
        resp.raise_for_status()
        data = resp.json()
    content = data["choices"][0]["message"]["content"]
    return json.loads(content), settings.openai_model


async def _call_gemini_json(system_prompt: str, user_prompt: str) -> Tuple[Dict[str, Any], str]:
    """Call Google Gemini generateContent API requesting JSON output."""
    model = settings.gemini_model
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={settings.gemini_api_key}"
    payload = {
        "systemInstruction": {"parts": [{"text": system_prompt}]},
        "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
        "generationConfig": {
            "temperature": 0.1,
            "responseMimeType": "application/json",
        },
    }
    async with httpx.AsyncClient(timeout=45.0) as client:
        resp = await client.post(url, json=payload)
        resp.raise_for_status()
        data = resp.json()
    text = data["candidates"][0]["content"]["parts"][0]["text"]
    return json.loads(text), model


def _resolve_authoritative_db_metadata(
    project: Optional[Dict[str, Any]],
    source_request: Optional[Dict[str, Any]],
) -> Tuple[Optional[str], Optional[str]]:
    """Read authoritative budget and timeline directly from MongoDB project/request records."""
    db_budget_str: Optional[str] = None
    db_timeline_str: Optional[str] = None

    if project and project.get("budget") is not None:
        db_budget_str = _format_currency_value(
            project.get("budget"), project.get("currency", "₹")
        )
    elif source_request and source_request.get("budget") is not None:
        db_budget_str = _format_currency_value(
            source_request.get("budget"), source_request.get("currency", "₹")
        )

    deadline_val = (
        (project.get("deadline") if project else None)
        or (source_request.get("expected_deadline") if source_request else None)
        or (project.get("original_deadline") if project else None)
    )
    days_val = (
        (project.get("duration_days") if project else None)
        or (source_request.get("duration_days") if source_request else None)
        or (project.get("original_duration_days") if project else None)
    )
    if deadline_val:
        db_timeline_str = f"{deadline_val} ({days_val} days)" if days_val else str(deadline_val)

    return db_budget_str, db_timeline_str


def _rule_based_analyze_request(
    raw_text: str,
    project: Optional[Dict[str, Any]] = None,
    source_request: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """
    Deterministic, rule-strict analyzer used when no external LLM key is configured.
    - Reads authoritative budget & timeline from MongoDB project/request (never extracts false 'Rs 5' substrings).
    - Preserves exact original client quotes verbatim.
    - Separates Confirmed, Unclear, Missing Information, and Unconfirmed Assumptions.
    """
    lower = raw_text.lower()
    quotes = _split_exact_sentences(raw_text)

    confirmed: List[str] = []
    unclear: List[str] = []
    missing: List[str] = []
    deliverables: List[Dict[str, str]] = []
    questions: List[str] = []
    assumptions: List[str] = []

    # Feature & page detection patterns (only added if explicitly requested by client)
    feature_rules = [
        (["e-commerce", "ecommerce", "online store", "online shop", "storefront"],
         "E-commerce website storefront",
         "Core E-Commerce Storefront Architecture",
         "Set up base storefront routing, layout shell, and responsive navigation.",
         "Architecture"),
        (["home page", "homepage", "landing page"],
         "Home page",
         "Home Page Implementation",
         "Build the main landing/home page with clear value proposition and navigation.",
         "Frontend Pages"),
        (["about page", "about us"],
         "About page",
         "About Page Implementation",
         "Create the About page presenting brand/company overview.",
         "Frontend Pages"),
        (["contact page", "contact form", "contact us"],
         "Contact page",
         "Contact Page Implementation",
         "Build Contact page with contact details and inquiry section.",
         "Frontend Pages"),
        (["product display", "product catalog", "product listing", "products page", "showcase products", "products"],
         "Product display / catalog section",
         "Product Display & Catalog Grid",
         "Implement product listing cards displaying product image, title, and price.",
         "E-Commerce Core"),
        (["shopping cart", "cart", "add to cart"],
         "Shopping cart functionality",
         "Shopping Cart Module",
         "Implement add-to-cart, item quantity adjustment, item removal, and cart subtotal calculation.",
         "E-Commerce Core"),
        (["checkout", "place order", "order summary"],
         "Order checkout flow",
         "Checkout Flow Implementation",
         "Implement order summary review and checkout submission workflow.",
         "E-Commerce Core"),
        (["mobile", "responsive", "phone", "tablet"],
         "Mobile-compatible / responsive website layout",
         "Mobile-Responsive Layout & Testing",
         "Ensure responsive breakpoints across mobile, tablet, and desktop viewports.",
         "UI/UX & QA"),
        (["login", "register", "authentication", "sign up", "user account", "customer account"],
         "User authentication / accounts",
         "User Authentication System",
         "Implement user registration, login, and session handling.",
         "Auth & Security"),
        (["blog", "articles", "news"],
         "Blog / articles section",
         "Blog & Content Listing",
         "Implement blog listing and article detail views.",
         "Content"),
        (["booking", "appointment", "schedule"],
         "Booking / appointment scheduling",
         "Booking & Scheduling Flow",
         "Implement date/time selection and booking confirmation flow.",
         "Core Feature"),
        (["search", "filter"],
         "Search and filtering",
         "Search & Filtering Controls",
         "Implement keyword search and attribute filters.",
         "Discovery"),
    ]

    seen_titles = set()
    for keywords, req_label, deliv_title, deliv_desc, deliv_cat in feature_rules:
        if any(kw in lower for kw in keywords):
            confirmed.append(req_label)
            if deliv_title not in seen_titles:
                deliverables.append(
                    {"title": deliv_title, "description": deliv_desc, "category": deliv_cat}
                )
                seen_titles.add(deliv_title)

    # Also incorporate explicit expected_deliverables from the accepted project request if present
    if source_request and source_request.get("expected_deliverables"):
        for exp in source_request["expected_deliverables"]:
            title = str(exp).strip()
            if title and title.lower() not in seen_titles:
                deliverables.append(
                    {
                        "title": title,
                        "description": "Requested in client project brief submission.",
                        "category": "Client Requested",
                    }
                )
                seen_titles.add(title.lower())

    if not confirmed:
        confirmed.append("Custom software project based on client request (specific modules pending clarification)")
        deliverables.append(
            {
                "title": "Initial Discovery & Architecture Specification",
                "description": "Document confirmed pages, user flows, and technical architecture after client clarification.",
                "category": "Discovery",
            }
        )

    # Unclear / Ambiguous Statements (NEVER promoted to confirmed requirements)
    if "simple shopping cart" in lower or "simple cart" in lower:
        unclear.append("'Simple shopping cart' — unclear whether cart supports guest checkout, persistence across sessions, tax/shipping calculation, or order submission.")
        questions.append("What exact actions should the 'simple shopping cart' support (guest cart, tax/shipping calculation, or direct checkout)?")
    elif "simple" in lower or "basic" in lower:
        unclear.append("Qualifier 'simple'/'basic' is subjective and does not specify exact feature depth or visual complexity.")
        questions.append("What specific capabilities do you consider essential vs. out of scope for the initial version?")

    if any(k in lower for k in ["product display", "product catalog", "products"]):
        unclear.append("'Product display' — unclear whether individual product detail pages, category navigation, or image zoom/galleries are required.")
        questions.append("Do products need dedicated detail pages, multiple photos, and categories, or just a single listing grid?")

    if "work on mobile" in lower or "mobile" in lower:
        unclear.append("'Mobile compatibility' — unclear whether responsive mobile browser support is sufficient or if a PWA/native mobile app is expected.")
        questions.append("Is a mobile-responsive website sufficient, or do you also expect installable PWA / native mobile app support?")

    if "contact page" in lower and "form" not in lower:
        unclear.append("'Contact page' — unclear if it displays static contact details or requires an interactive inquiry form.")
        questions.append("Should the Contact page include an automated inquiry form with email delivery, or static contact details only?")

    if any(k in lower for k in ["payment", "checkout", "pay online"]) and not any(
        p in lower for p in ["razorpay", "stripe", "paypal", "payu", "cashfree", "phonepe", "paytm", "upi", "cod", "cash on delivery"]
    ):
        unclear.append("Payment/checkout was mentioned without naming the payment provider or accepted payment methods.")

    if any(k in lower for k in ["admin", "dashboard", "manage products"]) and not any(
        r in lower for r in ["permission", "role", "super admin", "staff", "multi-user"]
    ):
        unclear.append("Admin management was referenced without defining user roles, permissions, or approval workflows.")

    # Authoritative Budget & Timeline from MongoDB (never false-match words like 'orders 5' -> 'Rs. 5')
    db_budget_str, db_timeline_str = _resolve_authoritative_db_metadata(project, source_request)

    if db_budget_str:
        mentioned_budget = db_budget_str
    else:
        budget_match = re.search(
            r"((?:₹|€|\$|\b(?:rs\.?|inr|usd|eur|gbp))\s*\d[\d,]*(?:\.\d+)?)",
            raw_text,
            re.IGNORECASE,
        )
        mentioned_budget = budget_match.group(1).strip() if budget_match else "Not specified"

    if db_timeline_str:
        mentioned_timeline = db_timeline_str
    else:
        timeline_match = re.search(r"(\b\d+\s*(?:days?|weeks?|months?)\b)", raw_text, re.IGNORECASE)
        mentioned_timeline = timeline_match.group(1).strip() if timeline_match else "Not specified"

    platform = (
        "Website (Web Browser" + (" + Mobile Responsive)" if "mobile" in lower else ")")
        if any(k in lower for k in ["website", "web app", "storefront", "e-commerce", "ecommerce", "page"])
        else "Not specified"
    )

    # Missing Information Detection (explicit, domain-aware, never marks provided info as missing)
    if mentioned_budget == "Not specified":
        missing.append("Project budget / pricing expectations — Not specified.")
        questions.append("What is your target budget range for the initial phase?")

    if mentioned_timeline == "Not specified":
        missing.append("Target launch deadline or timeline — Not specified.")
        questions.append("Do you have a target launch date or preferred timeline?")

    is_ecommerce = any(k in lower for k in ["e-commerce", "ecommerce", "cart", "store", "shop", "product"])
    if is_ecommerce:
        if not any(k in lower for k in ["razorpay", "stripe", "paypal", "payu", "cashfree", "phonepe", "paytm", "instamojo", "square", "cod", "cash on delivery"]):
            missing.append("Payment gateway / provider name (e.g., Razorpay, Stripe, PayPal, or Cash on Delivery) — Not specified.")
            questions.append("Which payment gateway/provider (e.g., Razorpay, Stripe, PayPal, or COD) should be integrated?")

        if not any(k in lower for k in ["shiprocket", "delhivery", "fedex", "dhl", "bluedart", "shipping", "delivery integration", "delivery partner", "shipping rate", "tracking"]):
            missing.append("Shipping and delivery integration (shipping partner API, delivery zones, flat vs. dynamic rates, tracking) — Not specified.")
            questions.append("How will shipping and delivery be handled (flat-rate shipping, local pickup, or courier API integration like Shiprocket/Delhivery)?")

        if not any(k in lower for k in ["return policy", "refund", "cancellation policy", "exchange policy"]):
            missing.append("Return, refund, and order cancellation policy — Not specified.")
            questions.append("What is your return, refund, and order cancellation policy to display and enforce?")

        if not any(k in lower for k in ["variant", "size", "color", "sku", "inventory", "quantity of products", "how many products"]) and not re.search(r"\b\d+\s+products?\b", lower):
            missing.append("Product quantity and product variants (catalog size, SKUs, sizes, colors, stock tracking) — Not specified.")
            questions.append("Approximately how many products will you launch with, and do items have variants such as size, color, or stock limits?")

        if not any(k in lower for k in ["admin role", "admin permission", "rbac", "staff role", "manager role", "super admin"]):
            missing.append("Admin permissions and roles (single owner vs. staff/manager role permissions for catalog & orders) — Not specified.")
            questions.append("Who will manage the store backend, and do you need role-based admin permissions (e.g., owner vs. inventory/order staff)?")

    if not any(k in lower for k in ["domain", "hosting", "deploy", "server", "vercel", "aws", "netlify", "render", "digitalocean", "vps"]):
        missing.append("Hosting and domain requirements (domain ownership, cloud hosting provider, SSL setup) — Not specified.")
        questions.append("Do you already own a domain name and hosting account, or should hosting and deployment setup be included?")

    if not any(k in lower for k in ["security", "ssl", "https", "pci", "encryption", "2fa", "rate limit", "owasp", "data protection"]):
        missing.append("Security requirements (authentication standards, HTTPS/SSL, rate limiting, data privacy/compliance) — Not specified.")
        questions.append("Are there specific security or compliance requirements (e.g., 2FA for admins, CAPTCHA/rate-limiting, or privacy policies)?")

    if not any(k in lower for k in ["performance", "load time", "page speed", "lighthouse", "caching", "cdn", "traffic", "concurrent"]):
        missing.append("Website performance expectations (page load targets, expected concurrent traffic, image/CDN optimization) — Not specified.")
        questions.append("Do you have expected monthly visitor volume or specific page load performance targets?")

    if not any(k in lower for k in ["smtp", "sendgrid", "ses", "mailgun", "postmark", "resend", "email notification", "transactional email", "order email"]):
        missing.append("Email notification configuration (SMTP/provider like SendGrid/SES, order & inquiry email triggers) — Not specified.")
        questions.append("Which email service (e.g., SMTP, SendGrid, Resend) should send order confirmations and contact inquiry alerts?")

    if not any(k in lower for k in ["logo", "brand", "color", "copy", "images", "photos"]):
        missing.append("Brand assets (logo, color palette, product photos, and page copy) — Not specified.")
        questions.append("Will you provide brand assets (logo, product photographs, page copy), or is asset creation required?")

    # Unconfirmed Assumptions (NEVER promoted to confirmed requirements or deliverables)
    assumptions.append(
        "[UNCONFIRMED] Responsive web browser layout is assumed for mobile support instead of native iOS/Android apps. "
        "Explanation: Client requested mobile compatibility without mentioning app-store distribution; requires client confirmation."
    )
    if is_ecommerce:
        assumptions.append(
            "[UNCONFIRMED] Single-vendor storefront with a standard product catalog (no multi-warehouse or marketplace vendor splits) is assumed. "
            "Explanation: Multi-vendor and warehouse routing add substantial scope and were not requested."
        )
        assumptions.append(
            "[UNCONFIRMED] Third-party payment gateway fees, shipping carrier accounts, and paid email/SMS APIs are excluded from development cost. "
            "Explanation: Provider credentials and merchant accounts are typically owned directly by the client."
        )
    assumptions.append(
        "[UNCONFIRMED] Client will supply final logo, brand guidelines, product images, and legal/policy copy prior to launch. "
        "Explanation: Content copywriting and photography are not confirmed in the request."
    )

    goal_summary = quotes[0] if quotes else "Not specified"

    return {
        "confirmed_requirements": _dedupe_str_list(confirmed),
        "unclear_requirements": _dedupe_str_list(unclear) if unclear else ["No ambiguous phrases detected; confirm detailed acceptance criteria with the client."],
        "missing_information": _dedupe_str_list(missing),
        "original_client_quotes": quotes,
        "deliverables_checklist": deliverables,
        "questions_for_client": _dedupe_str_list(questions),
        "suggested_assumptions": _dedupe_str_list(assumptions),
        "extracted_metadata": {
            "target_platform": platform,
            "mentioned_budget": mentioned_budget,
            "mentioned_timeline": mentioned_timeline,
            "client_goal_summary": goal_summary,
        },
        "approved_features": [],
    }


def _generate_rule_based_suggestions(project: Dict[str, Any], brief_content: Dict[str, Any]) -> List[Dict[str, Any]]:
    """Generate contextual, optional feature suggestions without touching official scope."""
    confirmed_text = " ".join(brief_content.get("confirmed_requirements", [])).lower()
    desc_text = (project.get("description") or "").lower()
    combined = f"{confirmed_text} {desc_text}"
    base_budget = float(project.get("budget", 10000) or 10000)
    scale = max(0.5, min(2.5, base_budget / 10000.0))

    catalog = [
        {
            "key": "chatbot",
            "skip_if": ["chatbot", "ai assistant"],
            "title": "AI Chatbot Assistant",
            "category": "AI & Customer Support",
            "purpose": "Provide instant 24/7 answers to customer questions about products, pricing, and contact details.",
            "expected_benefit": "Reduces manual support inquiries, guides shoppers to relevant products, and boosts conversion rates.",
            "estimated_days": 3,
            "estimated_cost": round(2000 * scale, -1),
            "suggested_deliverables": [
                {"title": "Chatbot UI Widget", "description": "Responsive floating chat interface integrated across site pages.", "category": "Optional Feature"},
                {"title": "Chatbot Backend & FAQ Integration", "description": "Connect AI/FAQ knowledge base with product catalog context.", "category": "Optional Feature"},
            ],
        },
        {
            "key": "admin",
            "skip_if": ["admin dashboard", "admin panel"],
            "title": "Admin Product & Order Dashboard",
            "category": "Operations & Management",
            "purpose": "Allow the business owner to add, edit, or archive products and monitor incoming orders without developer help.",
            "expected_benefit": "Eliminates ongoing maintenance costs for catalog updates and centralizes order visibility.",
            "estimated_days": 4,
            "estimated_cost": round(3000 * scale, -1),
            "suggested_deliverables": [
                {"title": "Admin Authentication & Protected Portal", "description": "Role-secured admin login and dashboard shell.", "category": "Optional Feature"},
                {"title": "Product CRUD & Order Status Table", "description": "Create/edit/delete products with image URLs, pricing, and stock status.", "category": "Optional Feature"},
            ],
        },
        {
            "key": "search",
            "skip_if": ["search and filter", "search bar"],
            "title": "Smart Product Search & Filtering",
            "category": "UX & Discovery",
            "purpose": "Enable visitors to search products by keyword and filter by category or price range.",
            "expected_benefit": "Improves product discoverability and reduces bounce rates as the catalog grows.",
            "estimated_days": 2,
            "estimated_cost": round(1200 * scale, -1),
            "suggested_deliverables": [
                {"title": "Real-time Search Bar & Filter Sidebar", "description": "Category, price range, and sort controls.", "category": "Optional Feature"},
            ],
        },
        {
            "key": "email",
            "skip_if": ["email notification", "transactional email"],
            "title": "Automated Email Notifications",
            "category": "Communication",
            "purpose": "Send instant confirmation emails for contact form inquiries and shopping cart order requests.",
            "expected_benefit": "Builds immediate customer trust and ensures the team never misses a lead or order.",
            "estimated_days": 2,
            "estimated_cost": round(1000 * scale, -1),
            "suggested_deliverables": [
                {"title": "Email Templates & SMTP/API Hook", "description": "Branded inquiry and order confirmation email workflows.", "category": "Optional Feature"},
            ],
        },
        {
            "key": "security",
            "skip_if": ["rate limiting", "security hardening"],
            "title": "Security Hardening & Form Spam Protection",
            "category": "Security & Reliability",
            "purpose": "Add input sanitization, API rate limiting, and anti-spam protection on public forms and endpoints.",
            "expected_benefit": "Protects business inbox and store endpoints from automated abuse and vulnerabilities.",
            "estimated_days": 1,
            "estimated_cost": round(800 * scale, -1),
            "suggested_deliverables": [
                {"title": "Rate Limiting & Validation Middleware", "description": "Server-side validation, CORS hardening, and anti-spam protection.", "category": "Optional Feature"},
            ],
        },
    ]

    suggestions = []
    for item in catalog:
        if any(skip in combined for skip in item["skip_if"]):
            continue
        suggestions.append(
            {
                "title": item["title"],
                "category": item["category"],
                "purpose": item["purpose"],
                "expected_benefit": item["expected_benefit"],
                "estimated_days": item["estimated_days"],
                "estimated_cost": float(item["estimated_cost"]),
                "suggested_deliverables": item["suggested_deliverables"],
            }
        )
    return suggestions[:5]


async def generate_project_brief(
    raw_client_request: str,
    project: Optional[Dict[str, Any]] = None,
    source_request: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """Generate a structured 7-section project brief using Live LLM or built-in rule-based NLP analyzer."""
    use_live = settings.ai_mode != "rule_based" and (bool(settings.openai_api_key) or bool(settings.gemini_api_key))
    db_budget_str, db_timeline_str = _resolve_authoritative_db_metadata(project, source_request)

    if use_live:
        context_block = ""
        if db_budget_str or db_timeline_str:
            context_block = (
                f"\nAuthoritative Project Record (from database — do not alter): "
                f"Budget={db_budget_str or 'Not specified'}, Deadline/Timeline={db_timeline_str or 'Not specified'}\n"
            )
        user_prompt = f"{context_block}Client Request:\n\"\"\"\n{raw_client_request}\n\"\"\""
        try:
            if settings.openai_api_key:
                raw_json, model_name = await _call_openai_json(BRIEF_SYSTEM_PROMPT, user_prompt)
            else:
                raw_json, model_name = await _call_gemini_json(BRIEF_SYSTEM_PROMPT, user_prompt)
            brief = _normalize_brief_dict(
                raw_json,
                raw_client_request,
                db_budget_str=db_budget_str,
                db_timeline_str=db_timeline_str,
            )
            return {
                "ai_mode": "live_llm",
                "ai_model": model_name,
                "ai_notice": f"Generated using Live LLM ({model_name}). Budget and timeline reflect stored project values.",
                "raw_client_request": raw_client_request,
                "brief": brief,
            }
        except Exception as exc:
            fallback_brief = _rule_based_analyze_request(raw_client_request, project=project, source_request=source_request)
            return {
                "ai_mode": "rule_based",
                "ai_model": "briefready-nlp-v2",
                "ai_notice": f"External LLM unavailable ({type(exc).__name__}); used BriefReady built-in NLP analyzer.",
                "raw_client_request": raw_client_request,
                "brief": fallback_brief,
            }

    fallback_brief = _rule_based_analyze_request(raw_client_request, project=project, source_request=source_request)
    return {
        "ai_mode": "rule_based",
        "ai_model": "briefready-nlp-v2",
        "ai_notice": "Analyzed with BriefReady built-in NLP rule engine using database project budget and deadline.",
        "raw_client_request": raw_client_request,
        "brief": fallback_brief,
    }


async def generate_ai_suggestions(project: Dict[str, Any], brief_content: Dict[str, Any]) -> Dict[str, Any]:
    """Generate optional improvement suggestions for a project brief without altering official scope."""
    use_live = settings.ai_mode != "rule_based" and (bool(settings.openai_api_key) or bool(settings.gemini_api_key))

    if use_live:
        user_prompt = (
            f"Project: {project.get('name')} | Currency: {project.get('currency', '₹')} | "
            f"Current Budget: {project.get('budget')} | Duration: {project.get('duration_days')} days\n"
            f"Confirmed Requirements: {json.dumps(brief_content.get('confirmed_requirements', []))}\n"
            f"Missing Information: {json.dumps(brief_content.get('missing_information', []))}"
        )
        try:
            if settings.openai_api_key:
                raw_json, model_name = await _call_openai_json(SUGGESTIONS_SYSTEM_PROMPT, user_prompt)
            else:
                raw_json, model_name = await _call_gemini_json(SUGGESTIONS_SYSTEM_PROMPT, user_prompt)
            suggestions = raw_json.get("suggestions") or []
            return {
                "ai_mode": "live_llm",
                "ai_model": model_name,
                "ai_notice": f"Suggestions generated by Live LLM ({model_name}). Suggestions never alter official scope automatically.",
                "suggestions": suggestions,
            }
        except Exception as exc:
            return {
                "ai_mode": "rule_based",
                "ai_model": "briefready-suggester-v1",
                "ai_notice": f"External LLM unavailable ({type(exc).__name__}); used BriefReady built-in suggestion analyzer.",
                "suggestions": _generate_rule_based_suggestions(project, brief_content),
            }

    return {
        "ai_mode": "rule_based",
        "ai_model": "briefready-suggester-v1",
        "ai_notice": "Generated with BriefReady built-in suggestion analyzer. Suggestions never alter official scope automatically.",
        "suggestions": _generate_rule_based_suggestions(project, brief_content),
    }
