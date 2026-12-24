from contextlib import closing
from datetime import datetime, timedelta
from pathlib import Path
import streamlit as st
from db.repository import connect, rows, seed, TZ
from core.scheduler import windows
from core.simulation import compare
from core.impact import impact
from ai.advisor import explain
from views.household import household
from views.results import dashboard,timeline,compare_table,lab
from views.budget import budget

st.set_page_config(page_title="PowerPilot AI",page_icon="⚡",layout="wide")
st.session_state.setdefault("rev",0)
st.sidebar.title("⚡ PowerPilot AI")
st.sidebar.caption("KARACHI   /   ENERGY PLANNER")
mode = st.sidebar.segmented_control("Workspace",["Demo","My home"],default="Demo",required=True)
demo = mode=="Demo"
page = st.sidebar.radio("Navigate",["Dashboard","Household","Autopilot","Blackout Lab","Forecast & Budget","AI Advisor"])
today = datetime.now(TZ).date()
date = st.sidebar.date_input("Planning day",today+timedelta(days=1))
day = datetime.combine(date,datetime.min.time(),tzinfo=TZ)
Path("data").mkdir(exist_ok=True)
with closing(connect("data/demo.db" if demo else "data/home.db")) as c:
    if demo and st.sidebar.button("Restore demo"):
        seed(c)
        st.session_state.clear()
        st.rerun()
    h,b = rows(c,"household")[0],rows(c,"battery")[0]
    a = {r["id"]:r for r in rows(c,"appliance")}
    n = rows(c,"need")
    args = n,a,b,windows(rows(c,"outage"),day),day
    base,p = compare(args)
    st.sidebar.info("Local estimates only. No utility feed, charging or hardware control. Never rely on this plan for medical equipment.")
    st.caption(("DEMO   /   " if demo else "PERSONAL   /   ")+h["name"]+"   ·   "+h["area"])
    st.title(page)
    if page=="Dashboard":
        dashboard(args,base,p)
    elif page=="Household":
        household(c,h,b,a)
    elif page=="Forecast & Budget":
        budget(c,h,demo)
    elif not n:
        st.info("Add appliances and needs in Household first.")
    elif page=="Autopilot":
        st.caption("Fixed starts at the earliest requested time. Adaptive compares priority, deadlines and energy use every 15 minutes. Neither assumes recharging.")
        compare_table(n,base,p)
        choice = st.radio("Timeline",["Adaptive","Fixed"],horizontal=True)
        timeline(args,p if choice=="Adaptive" else base)
    elif page=="Blackout Lab":
        lab(args,p)
    else:
        lang = st.radio("Language",["Roman Urdu","English"],horizontal=True)
        online = st.checkbox("Let Groq choose the focus using task counts and backup Wh")
        stats = dict(completed=impact(n,p)["Tasks complete"],unmet=len(p["reasons"]),wh=p["used"])
        message,source = explain(stats,lang=="Roman Urdu",online)
        st.caption(source)
        st.info(message)
        if online and source.startswith("Offline"):
            st.caption("Groq unavailable. Check SDK, model and environment settings.")
