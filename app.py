import html
import tempfile
from pathlib import Path
import streamlit as st
from src.answer import add_pdf, answer

# Configure wide layout, page title, and icon (must be the first Streamlit call)
st.set_page_config(
    page_title="Insurance Policy Q&A",
    page_icon="🛡️",
    layout="wide",
)

# Single CSS block for custom styling (buttons, source cards, badges, answer box)
st.markdown(
    """
    <style>
    .stButton > button {
        background-color: #0F766E;
        color: #FFFFFF;
        border: none;
        border-radius: 10px;
        padding: 0.5rem 1.25rem;
        font-weight: 600;
        transition: all 0.2s ease;
    }
    .stButton > button:hover {
        background-color: #115E59;
        color: #FFFFFF;
        transform: translateY(-2px);
        box-shadow: 0 6px 16px rgba(15, 118, 110, 0.25);
    }
    .stButton > button:focus,
    .stButton > button:active {
        background-color: #0F766E;
        color: #FFFFFF;
    }
    .source-card {
        background-color: #FFFFFF;
        border: 1px solid #E2E8F0;
        border-radius: 12px;
        padding: 1rem 1.15rem;
        margin-bottom: 0.85rem;
        box-shadow: 0 2px 8px rgba(15, 23, 42, 0.05);
        transition: transform 0.2s ease, box-shadow 0.2s ease;
    }
    .source-card:hover {
        transform: translateY(-2px);
        box-shadow: 0 8px 20px rgba(15, 23, 42, 0.09);
    }
    .source-meta {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 0.4rem;
        margin-bottom: 0.5rem;
        font-size: 0.9rem;
        color: #334155;
    }
    .source-snippet {
        font-size: 0.86rem;
        color: #475569;
        line-height: 1.5;
    }
    .company-badge {
        display: inline-block;
        padding: 0.2rem 0.65rem;
        border-radius: 999px;
        font-size: 0.75rem;
        font-weight: 700;
        letter-spacing: 0.03em;
        text-transform: uppercase;
    }
    .badge-hdfcergo { background-color: #FEE2E2; color: #991B1B; }
    .badge-icicilombard { background-color: #FFEDD5; color: #9A3412; }
    .badge-lic { background-color: #DBEAFE; color: #1E40AF; }
    .badge-maxlife { background-color: #EDE9FE; color: #5B21B6; }
    .badge-sbilife { background-color: #E0F2FE; color: #075985; }
    .badge-starhealth { background-color: #FEF3C7; color: #92400E; }
    .badge-tataaig { background-color: #CCFBF1; color: #115E59; }
    .badge-default { background-color: #E2E8F0; color: #334155; }
    .answer-box {
        background-color: #F0FDFA;
        border-left: 4px solid #0F766E;
        border-radius: 8px;
        padding: 1rem 1.25rem;
        margin: 0.5rem 0 1.25rem 0;
        color: #0F172A;
        line-height: 1.6;
    }
    </style>
    """,
    unsafe_allow_html=True,
)

SUPPORTED_POLICIES = [
    ("hdfcergo", "HDFC ERGO", "Optima Secure (Policy Wording)"),
    ("icicilombard", "ICICI Lombard", "Complete Health (Policy Wording)"),
    ("lic", "LIC", "Tech-Term (Brochure)"),
    ("maxlife", "Max Life", "Smart Secure (Brochure)"),
    ("sbilife", "SBI Life", "eShield (Brochure)"),
    ("sbilife", "SBI Life", "Saral Swadhan Supreme (Brochure)"),
    ("starhealth", "Star Health", "Comprehensive (Policy Wording)"),
    ("tataaig", "Tata AIG", "Medicare (Policy Wording)"),
]

COMPANY_BADGE_CLASSES = {
    "hdfcergo": "badge-hdfcergo",
    "icicilombard": "badge-icicilombard",
    "lic": "badge-lic",
    "maxlife": "badge-maxlife",
    "sbilife": "badge-sbilife",
    "starhealth": "badge-starhealth",
    "tataaig": "badge-tataaig",
}


def render_result(result: dict) -> None:
    """Display the styled answer box and retrieved source cards."""
    answer_text = result["answer"].strip()
    if answer_text == "Not found in the documents.":
        st.info(
            "Not found in the documents. Try naming the exact policy or "
            "asking about a topic included in your uploaded PDFs."
        )
        return

    st.subheader("Answer")
    safe_answer = html.escape(answer_text).replace("\n", "<br>")
    st.markdown(f'<div class="answer-box">{safe_answer}</div>', unsafe_allow_html=True)

    st.subheader("Sources")
    for chunk in result["chunks"]:
        company_key = chunk["company"].lower().replace(" ", "")
        badge_class = COMPANY_BADGE_CLASSES.get(company_key, "badge-default")
        safe_company = html.escape(chunk["company"])
        safe_file = html.escape(chunk["file"])
        raw_text = chunk.get("text", "")
        snippet = raw_text[:300].replace("\n", " ")
        if len(raw_text) > 300:
            snippet += "..."
        safe_snippet = html.escape(snippet)

        st.markdown(
            f"""
            <div class="source-card">
                <div class="source-meta">
                    <span class="company-badge {badge_class}">{safe_company}</span>
                    <span><code>{safe_file}</code></span>
                    <span>· Page <strong>{chunk['page']}</strong></span>
                </div>
                <div class="source-snippet">{safe_snippet}</div>
            </div>
            """,
            unsafe_allow_html=True,
        )


with st.sidebar:
    st.header("Supported Policies")
    st.caption("Indexed health and life insurance policy documents:")
    for company_id, display_name, policy_name in SUPPORTED_POLICIES:
        badge_class = COMPANY_BADGE_CLASSES.get(company_id, "badge-default")
        st.markdown(
            f'<span class="company-badge {badge_class}">{html.escape(display_name)}</span> {html.escape(policy_name)}',
            unsafe_allow_html=True,
        )

st.title("🛡️ Insurance Policy Q&A")
st.write("Ask questions, compare coverage across insurers, or upload additional policy PDFs.")

tab_ask, tab_compare, tab_upload, tab_about = st.tabs(["Ask", "Compare", "Upload", "About"])

with tab_ask:
    question = st.text_input(
        "Your question",
        placeholder="e.g., How much daily cash does HDFC ERGO Optima Secure give for a shared room?",
    )
    if st.button("Ask", key="ask_btn"):
        if not question.strip():
            st.warning("Please type a question first.")
        else:
            with st.spinner("Searching policies and generating answer..."):
                try:
                    result = answer(question.strip())
                except Exception as exc:
                    st.error(f"Could not generate an answer right now: {exc}")
                    result = None
            if result:
                render_result(result)

with tab_compare:
    company_options = sorted({cid: name for cid, name, _ in SUPPORTED_POLICIES}.items())
    company_labels = {cid: f"{name} ({cid})" for cid, name in company_options}
    company_ids = [cid for cid, _ in company_options]

    col1, col2 = st.columns(2)
    with col1:
        company_a = st.selectbox(
            "First company",
            company_ids,
            index=0,
            format_func=lambda cid: company_labels[cid],
        )
    with col2:
        company_b = st.selectbox(
            "Second company",
            company_ids,
            index=1 if len(company_ids) > 1 else 0,
            format_func=lambda cid: company_labels[cid],
        )

    compare_question = st.text_input(
        "Question to compare",
        placeholder="e.g., What is the waiting period for pre-existing diseases?",
    )
    if st.button("Compare", key="compare_btn"):
        if not compare_question.strip():
            st.warning("Please type a question to compare.")
        else:
            res_col1, res_col2 = st.columns(2)
            for col, cid in [(res_col1, company_a), (res_col2, company_b)]:
                with col:
                    st.markdown(f"### {company_labels[cid]}")
                    with st.spinner(f"Searching {company_labels[cid]}..."):
                        try:
                            res = answer(compare_question.strip(), company=cid)
                        except Exception as exc:
                            st.error(f"Could not generate an answer right now: {exc}")
                            res = None
                    if res:
                        render_result(res)

with tab_upload:
    st.write("Add a new policy PDF to the searchable knowledge base.")
    uploaded_file = st.file_uploader("Policy PDF", type=["pdf"])
    upload_company = st.text_input(
        "Company name",
        placeholder="e.g., bajajallianz",
    )
    if st.button("Upload & Index", key="upload_btn"):
        if uploaded_file is None:
            st.warning("Please select a PDF file first.")
        elif not upload_company.strip():
            st.warning("Please enter a company name.")
        else:
            with st.spinner("Parsing, embedding, and updating search index..."):
                try:
                    with tempfile.TemporaryDirectory() as tmp_dir:
                        temp_path = Path(tmp_dir) / uploaded_file.name
                        temp_path.write_bytes(uploaded_file.getbuffer())
                        chunks_added = add_pdf(temp_path, upload_company.strip())
                    if chunks_added == 0:
                        st.warning("No extractable text was found in this PDF.")
                    else:
                        st.success(f"Added {chunks_added} chunks for '{upload_company.strip()}' from {uploaded_file.name}.")
                except Exception as exc:
                    st.error(f"Could not process the PDF: {exc}")

with tab_about:
    st.subheader("How It Works")
    st.write(
        "This app answers questions strictly from the indexed health and life insurance policy PDFs "
        "using a Retrieval-Augmented Generation (RAG) pipeline:"
    )
    st.markdown(
        """
        - **Parsing & Chunking:** PDFs are extracted page-by-page with PyMuPDF and split into overlapping 300-word chunks.
        - **Hybrid Retrieval:** Combines `BAAI/bge-small-en-v1.5` vector search in ChromaDB with BM25 keyword search via Reciprocal Rank Fusion (RRF).
        - **Grounded Answers:** Top passages are sent to Gemini (`gemini-3.6-flash`), which answers strictly from the retrieved excerpts or replies *Not found in the documents.*
        """
    )
