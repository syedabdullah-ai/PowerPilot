import pandas as pd
import streamlit as st
import plotly.express as px
from datetime import timedelta
from core.impact import impact
from core.battery import usable,runtime
from core.simulation import rehearse,surprise,sizing
from core.readiness import readiness
from .household import clock


def compare_table(n,base,best):
    df = pd.DataFrame({"Fixed":impact(n,base),"Adaptive":impact(n,best)},dtype=float)
    df["Change"] = df.Adaptive-df.Fixed
    st.dataframe(df.round(2),use_container_width=True)
    st.caption("Need-hours count people’s requests. Shared loads draw power once. Backup hours count active quarter-hours.")


def timeline(args,p):
    n,a,b,off,day = args
    records = []
    for task in n:
        i = task["id"]
        title = f"{i} · {task['member']} / {a[task['appliance_id']]['name']}"
        for t in sorted(p["slots"][i]):
            start = day+timedelta(minutes=t*15)
            records.append(dict(Need=title,Start=start,End=start+timedelta(minutes=15),
                                Supply="Backup" if t in p["down"] else "Grid"))
    if records:
        fig = px.timeline(records,x_start="Start",x_end="End",y="Need",color="Supply",
                          color_discrete_map={"Backup":"#FFB84D","Grid":"#4388FF"})
        fig.update_xaxes(tickformat="%H:%M")
        fig.update_layout(height=170+42*len(n),margin=dict(t=5,b=10),legend_orientation="h")
        st.plotly_chart(fig,use_container_width=True)
    report = []
    for task in n:
        i = task["id"]
        v = sorted(p["slots"][i])
        report.append({"Member":task["member"],"Device":a[task["appliance_id"]]["name"],
                       "Window":clock(task["earliest"])+" – "+clock(task["deadline"]),
                       "Priority":task["priority"],"Start":clock(v[0]) if v else "—",
                       "Minutes":len(v)*15,"Requested":task["duration_min"],"Minimum":task["minimum_minutes"],
                       "Result":p["reasons"].get(i,"Complete")})
    st.dataframe(report,hide_index=True,use_container_width=True)


def dashboard(args,base,p):
    n,a,b,off,day = args
    wh = usable(**b)
    sizing_result = sizing(n,a,b,p)
    score,parts = readiness(n,p,sizing_result["Preferred Wh"],wh)
    first = min(p["down"],default=None)
    end = first
    while end in p["down"]:
        end += 1
    st.caption("MANUAL SCHEDULE   /   "+day.strftime("%d %b %Y")+"   /   ASIA/KARACHI")
    cols = st.columns(3)
    cols[0].metric("First planned outage",clock(first) if first is not None else "None",
                   ("Until "+clock(end)) if first is not None else None,delta_color="off",border=True)
    cols[1].metric("Usable backup",f"{wh:,.0f} Wh",border=True)
    cols[2].metric("Readiness",f"{score}/100" if score is not None else "—",border=True)
    with st.expander("How readiness works"):
        for k,v in parts.items():
            st.write(k,"→",f"{v:.0%}" if v is not None else "N/A")
        st.caption("Energy compares usable Wh to preferred outage demand. Other components count essential tasks, minimum minutes and all completed tasks. Missing components are excluded and weights rescaled. Heuristic only.")
    st.subheader("Action center")
    if not n:
        st.info("Start in Household. Add an appliance and a member’s need.")
        return
    if not off:
        st.info("No outage entered. Add a manual window in Household.")
    if p["reasons"]:
        for i,reason in p["reasons"].items():
            task = next(t for t in n if t["id"]==i)
            st.warning(f"{task['member']} · {a[task['appliance_id']]['name']} — {reason}")
    else:
        st.success("All requested tasks fit the current plan.")
    st.write(f"**{wh-p['spent']:.0f} Wh remaining** after scheduled backup use")
    if wh:
        st.progress(min(1.,p["spent"]/wh),text=f"{p['spent']:.0f} Wh allocated")
    load = st.number_input("Estimate runtime at a constant load · W",0,100000,100)
    hours = runtime(wh,load)
    st.caption("Above inverter limit" if load>b["inverter_w"] else
               f"Ideal runtime at this load · {hours:.2f} hours" if hours is not None else "Enter a nonzero load.")
    st.subheader("Plan comparison")
    compare_table(n,base,p)


def lab(args,p):
    st.caption("SIMULATION ONLY   /   Household records stay unchanged.")
    start = st.selectbox("Rehearsal start",range(96),72,format_func=clock)
    st.dataframe(pd.DataFrame(rehearse(args,start)).round(2),hide_index=True,use_container_width=True)
    st.caption("Each rehearsal replaces manual outages. Unmet tasks reflect adaptive scheduling. Sizing assumes all preferred loads, including grid-only devices, within deadlines. Ah alone cannot resolve inverter or eligibility conflicts.")
    st.subheader("Unexpected outage")
    cut = st.selectbox("Grid goes down at",range(96),88,format_func=clock)
    hours = st.slider("Additional window · hours",1,12,2)
    if st.toggle("Apply surprise and replan"):
        base,best = surprise(args,p,cut,hours)
        st.info(f"Frozen through the start of {clock(cut)}. Both plans inherit the same past. The new outage merges with manual windows.")
        st.write("Original vs revised tasks completed",impact(args[0],p)["Tasks complete"],"→",impact(args[0],best)["Tasks complete"])
        compare_table(args[0],base,best)
        timeline(args,best)
