import streamlit as st
import pandas as pd
import plotly.graph_objects as go
from ai.forecast import validate,forecast
from db.repository import rows
from .household import save

cached = st.cache_data(max_entries=16)(forecast)


def budget(c,h,demo):
    rate = st.number_input("Effective rate · PKR/kWh",0.,value=h["tariff"])
    if st.button("Save rate"):
        save(c,"UPDATE household SET tariff=?",(rate,))
    if not demo:
        file = st.file_uploader("Hourly CSV · timestamp,kwh · 48+ rows",type="csv")
        if file:
            try:
                series = validate(pd.read_csv(file))
                if st.button("Replace local history with validated CSV"):
                    with c:
                        c.execute("DELETE FROM energyhistory")
                        c.executemany("INSERT INTO energyhistory VALUES(1,?,?,'User CSV')",
                                      [(t.isoformat(),x) for t,x in series.items()])
                    st.rerun()
            except (ValueError,TypeError,OverflowError) as e:
                st.error(str(e))
    else:
        st.info("Synthetic demo history. Switch to My home to import a CSV.")
    data = rows(c,"energyhistory")
    if not data:
        st.info("Import hourly consumption to forecast demand.")
        return
    s = validate(pd.DataFrame(data))
    future,metrics,model = cached(s)
    st.caption(data[0]["source"]+" · Next 24 hours after last observation · "+model+" · Chronos disabled")
    fig = go.Figure()
    for title,values,color in [("History",s.tail(72),"#599FFF"),("Forecast",future,"#46DEAE")]:
        fig.add_scatter(x=values.index,y=values.values,name=title,line_color=color)
    fig.update_layout(yaxis_title="Hourly kWh",height=330,margin=dict(t=10,b=15),legend_orientation="h")
    st.plotly_chart(fig,use_container_width=True)
    cost = rate*future.sum()
    left,right = st.columns(2)
    left.metric("24-hour demand",f"{future.sum():.2f} kWh")
    right.metric("Energy only",f"PKR {cost:,.2f}",f"{cost-h['budget']:+.2f} vs daily budget",delta_color="inverse")
    st.warning(f"Peak forecast · {future.idxmax():%d %b %H:%M} · {future.max():.2f} kWh. Consider shifting flexible loads.")
    st.caption("Excludes other charges. Demand forecasts do not predict outages. Final 24-hour test errors in kWh. Prior-day validation MAE selects the model when available.")
    st.dataframe(pd.DataFrame(metrics).T.round(4))
