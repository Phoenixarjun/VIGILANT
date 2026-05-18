"""
VIGILANT EDA Dashboard — Phase 4
Compatible: Dash 4.x, Plotly 5.x, Python 3.9+
"""

import traceback
import polars as pl
import pandas as pd
import numpy as np
import dash
from dash import dcc, html, dash_table, Input, Output, State, ctx
import plotly.express as px
import plotly.graph_objects as go
from pathlib import Path

# ─── Paths ────────────────────────────────────────────────────────────────────
BASE_DIR = Path(__file__).resolve().parents[2]
DATA_PATH = BASE_DIR / "data" / "02_intermediate" / "train.parquet"

# ─── Color Tokens ─────────────────────────────────────────────────────────────
DARK = {
    "brand_primary": "#0B1F3A", "brand_accent": "#5B4BFF",
    "brand_highlight": "#22D3EE", "status_success": "#10B981",
    "status_warning": "#F59E0B", "status_error": "#EF4444",
    "bg_main": "#020617", "bg_surface": "#0F172A",
    "bg_card": "#1E293B", "bg_hover": "#334155",
    "text_primary": "#F8FAFC", "text_secondary": "#94A3B8",
    "text_tertiary": "#64748B", "border": "#1F2937",
    "shadow": "rgba(0,0,0,0.6)",
}
LIGHT = {
    "brand_primary": "#1E3A5F", "brand_accent": "#4F46E5",
    "brand_highlight": "#0891B2", "status_success": "#059669",
    "status_warning": "#D97706", "status_error": "#DC2626",
    "bg_main": "#F0F4F8", "bg_surface": "#E2E8F0",
    "bg_card": "#FFFFFF", "bg_hover": "#CBD5E1",
    "text_primary": "#0F172A", "text_secondary": "#475569",
    "text_tertiary": "#94A3B8", "border": "#CBD5E1",
    "shadow": "rgba(15,23,42,0.12)",
}


# ─── Data ─────────────────────────────────────────────────────────────────────
def load_data():
    if not DATA_PATH.exists():
        print(f"[WARN] Data not found: {DATA_PATH}")
        return pd.DataFrame(columns=["transaction_id", "timestamp", "amount", "is_fraud", "source"]), pd.DataFrame()
    print(f"Loading {DATA_PATH}...")
    df = pl.read_parquet(DATA_PATH).to_pandas()
    df["class_label"] = df["is_fraud"].map({0: "Safe", 1: "Fraud"})
    df["log_amount"] = np.log10(df["amount"] + 1)
    
    # Pre-sample heavy data at load time
    df_sample = df.sample(min(50_000, len(df)), random_state=42)
    print(f"Loaded {len(df):,} rows. Sampled {len(df_sample):,} for heavy plots.")
    return df, df_sample


DF_FULL, DF_SAMPLE = load_data()


# ─── UI Helpers ───────────────────────────────────────────────────────────────
def kpi_card(title, value, subtitle="", color="#5B4BFF", C=DARK):
    return html.Div(style={
        "background": C["bg_card"], "borderRadius": "14px",
        "padding": "22px 26px", "border": f"1px solid {C['border']}",
        "boxShadow": f"0 4px 24px {C['shadow']}", "flex": "1",
        "minWidth": "160px", "position": "relative", "overflow": "hidden",
    }, children=[
        html.Div(style={
            "position": "absolute", "top": "0", "left": "0", "right": "0",
            "height": "3px",
            "background": f"linear-gradient(90deg, {color}, transparent)",
            "borderRadius": "14px 14px 0 0",
        }),
        html.P(title, style={
            "color": C["text_tertiary"], "fontSize": "11px", "margin": "0",
            "fontWeight": "600", "letterSpacing": "0.08em", "textTransform": "uppercase",
        }),
        html.H2(value, style={
            "color": C["text_primary"], "fontSize": "32px",
            "margin": "8px 0 4px", "fontWeight": "700",
            "letterSpacing": "-0.02em", "lineHeight": "1",
        }),
        html.P(subtitle, style={
            "color": C["text_tertiary"], "fontSize": "12px", "margin": "0",
        }) if subtitle else html.Span(),
    ])


def section_hdr(label, C=DARK):
    return html.Div(style={
        "display": "flex", "alignItems": "center",
        "gap": "10px", "marginBottom": "14px",
    }, children=[
        html.Div(style={
            "width": "3px", "height": "18px",
            "background": C["brand_accent"], "borderRadius": "2px",
        }),
        html.H3(label, style={
            "color": C["text_primary"], "fontSize": "14px",
            "margin": "0", "fontWeight": "600",
        }),
    ])


def card(children, C=DARK, mb="20px"):
    return html.Div(style={
        "background": C["bg_card"], "borderRadius": "14px",
        "padding": "22px 24px", "border": f"1px solid {C['border']}",
        "boxShadow": f"0 2px 16px {C['shadow']}", "marginBottom": mb,
    }, children=children)


def pill(text):
    return html.Span(text, style={
        "display": "inline-block", "padding": "3px 11px",
        "borderRadius": "99px", "fontSize": "11px",
        "background": "rgba(148,163,184,0.1)", "color": "#94A3B8",
        "fontFamily": "'DM Mono', monospace", "marginRight": "6px", "marginBottom": "6px",
    })


def base_layout(fig, C, h=360):
    layout_update = dict(
        paper_bgcolor=C["bg_card"],
        plot_bgcolor=C["bg_card"],
        font=dict(color=C["text_secondary"], family="DM Sans, sans-serif", size=12),
        legend=dict(font=dict(color=C["text_secondary"], size=11),
                    bgcolor="rgba(0,0,0,0)"),
        margin=dict(t=20, b=44, l=52, r=20),
        height=h,
        hoverlabel=dict(bgcolor=C["bg_hover"], font_color=C["text_primary"],
                        bordercolor=C["border"]),
    )
    
    # Avoid injecting invalid axis properties into Pie charts
    is_pie = False
    if hasattr(fig, "data") and fig.data:
        for trace in fig.data:
            if getattr(trace, "type", "") == "pie":
                is_pie = True
                break

    if not is_pie:
        layout_update["xaxis"] = dict(gridcolor=C["bg_hover"], linecolor=C["border"],
                                      tickfont=dict(color=C["text_tertiary"]))
        layout_update["yaxis"] = dict(gridcolor=C["bg_hover"], linecolor=C["border"],
                                      tickfont=dict(color=C["text_tertiary"]))

    fig.update_layout(**layout_update)
    return fig


# ─── Tab Builders ─────────────────────────────────────────────────────────────
def build_overview(df, C):
    total = len(df)
    fraud = int(df["is_fraud"].sum())
    safe = total - fraud
    rate = fraud / total * 100

    counts = df["class_label"].value_counts().reset_index()
    counts.columns = ["class_label", "count"]

    fig_donut = px.pie(
        counts, values="count", names="class_label",
        color="class_label",
        color_discrete_map={"Safe": C["status_success"], "Fraud": C["status_error"]},
        hole=0.65,
    )
    fig_donut.update_traces(
        textposition="outside", textinfo="percent+label",
        hovertemplate="<b>%{label}</b><br>%{value:,} transactions<br>%{percent}<extra></extra>",
        marker=dict(line=dict(color=C["bg_card"], width=3)),
    )
    base_layout(fig_donut, C, h=340)
    fig_donut.update_layout(
        showlegend=True,
        annotations=[dict(
            text=f"<b>{rate:.1f}%</b><br><span style='font-size:10px'>Fraud</span>",
            x=0.5, y=0.5, showarrow=False,
            font=dict(size=20, color=C["status_error"]),
        )],
    )

    fig_bar = go.Figure([
        go.Bar(name="Safe", x=["Dataset"], y=[safe],
               marker_color=C["status_success"], marker_line_width=0),
        go.Bar(name="Fraud", x=["Dataset"], y=[fraud],
               marker_color=C["status_error"], marker_line_width=0),
    ])
    fig_bar.update_layout(barmode="stack")
    base_layout(fig_bar, C, h=340)

    return html.Div(children=[
        section_hdr("Key Metrics", C),
        html.Div(style={"display": "flex", "gap": "14px", "flexWrap": "wrap", "marginBottom": "22px"},
                 children=[
                     kpi_card("Total Transactions", f"{total:,}", "Training set", C["brand_accent"], C),
                     kpi_card("Fraud Cases", f"{fraud:,}", f"{rate:.2f}% of total", C["status_error"], C),
                     kpi_card("Safe Cases", f"{safe:,}", f"{100-rate:.2f}% of total", C["status_success"], C),
                     kpi_card("Fraud Rate", f"{rate:.2f}%", "Highly imbalanced", C["status_warning"], C),
                 ]),
        html.Div(style={"display": "grid", "gridTemplateColumns": "1fr 1fr", "gap": "18px"}, children=[
            card([
                section_hdr("Class Balance", C),
                dcc.Graph(figure=fig_donut, config={"displayModeBar": False}),
            ], C),
            card([
                section_hdr("Volume: Safe vs Fraud", C),
                dcc.Graph(figure=fig_bar, config={"displayModeBar": False}),
                html.Div(style={
                    "marginTop": "12px", "padding": "12px 14px",
                    "background": C["bg_surface"], "borderRadius": "8px",
                    "borderLeft": f"3px solid {C['status_warning']}",
                }, children=[
                    html.P("Severe Class Imbalance", style={
                        "color": C["status_warning"], "fontSize": "12px",
                        "fontWeight": "600", "margin": "0 0 4px",
                    }),
                    html.P(
                        f"Only {rate:.2f}% fraud. Use SMOTE, class weights, or stratified splits.",
                        style={"color": C["text_tertiary"], "fontSize": "12px",
                               "margin": "0", "lineHeight": "1.6"},
                    ),
                ]),
            ], C),
        ]),
    ])


def build_financial(df, df_sample, C):
    fig_hist = px.histogram(
        df_sample, x="log_amount", color="class_label", nbins=60,
        color_discrete_map={"Safe": C["status_success"], "Fraud": C["status_error"]},
        barmode="overlay", opacity=0.78,
    )
    base_layout(fig_hist, C, h=340)
    fig_hist.update_layout(
        xaxis=dict(
            title="Transaction Amount",
            gridcolor=C["bg_hover"], linecolor=C["border"],
            tickmode="array",
            tickvals=[0, 1, 2, 3, 4],
            ticktext=["$1", "$10", "$100", "$1K", "$10K"],
            tickfont=dict(color=C["text_tertiary"]),
        ),
        yaxis=dict(title="Count", gridcolor=C["bg_hover"],
                   linecolor=C["border"], tickfont=dict(color=C["text_tertiary"])),
        bargap=0.02,
    )
    fig_hist.update_traces(
        hovertemplate="<b>%{data.name}</b><br>Log10: %{x:.2f}<br>Count: %{y:,}<extra></extra>")

    fig_violin = px.violin(
        df_sample, y="amount", x="class_label", color="class_label",
        color_discrete_map={"Safe": C["status_success"], "Fraud": C["status_error"]},
        box=True, points=False,
    )
    base_layout(fig_violin, C, h=360)
    fig_violin.update_layout(
        yaxis=dict(title="Amount ($)", gridcolor=C["bg_hover"],
                   linecolor=C["border"], tickfont=dict(color=C["text_tertiary"])),
    )

    stats = df.groupby("class_label")["amount"].describe().reset_index()
    stats.columns = ["Class", "Count", "Mean", "Std", "Min", "25%", "Median", "75%", "Max"]
    for col in ["Mean", "Std", "Min", "25%", "Median", "75%", "Max"]:
        stats[col] = stats[col].apply(lambda x: f"${x:,.2f}")
    stats["Count"] = stats["Count"].apply(lambda x: f"{int(x):,}")

    return html.Div(children=[
        section_hdr("Financial Distribution Analysis", C),
        html.Div(style={"marginBottom": "16px"}, children=[
            pill("Log10 scale applied"),
            pill("Violin sampled at 50K"),
            pill("Fraud shows distinct amount signature"),
        ]),
        card([section_hdr("Amount Histogram — Log10 Scale", C),
              dcc.Graph(figure=fig_hist, config={"displayModeBar": False})], C),
        card([section_hdr("Amount Distribution by Class — Violin", C),
              dcc.Graph(figure=fig_violin, config={"displayModeBar": False})], C),
        card([
            section_hdr("Descriptive Statistics", C),
            dash_table.DataTable(
                data=stats.to_dict("records"),
                columns=[{"name": c, "id": c} for c in stats.columns],
                style_cell={
                    "backgroundColor": C["bg_card"], "color": C["text_primary"],
                    "border": f"1px solid {C['border']}", "padding": "10px 14px",
                    "fontFamily": "'DM Mono', monospace", "fontSize": "12px",
                },
                style_header={
                    "backgroundColor": C["brand_primary"], "color": C["text_primary"],
                    "fontWeight": "600", "border": f"1px solid {C['border']}",
                    "fontFamily": "'DM Sans', sans-serif", "fontSize": "11px",
                    "letterSpacing": "0.05em", "textTransform": "uppercase",
                },
                style_data_conditional=[
                    {"if": {"row_index": 0},
                     "borderLeft": f"3px solid {C['status_success']}"},
                    {"if": {"row_index": 1},
                     "borderLeft": f"3px solid {C['status_error']}"},
                ],
            ),
        ], C),
    ])


def build_source(df, C):
    src = (
        df.groupby("source")
        .agg(total=("is_fraud", "count"), fraud=("is_fraud", "sum"))
        .reset_index()
    )
    src["fraud_rate"] = src["fraud"] / src["total"] * 100
    src["safe"] = src["total"] - src["fraud"]
    src["label"] = src["source"].str.replace("_", " ").str.title()

    fig_rate = px.bar(
        src, x="label", y="fraud_rate",
        color="fraud_rate",
        color_continuous_scale=[[0, C["brand_accent"]], [1, C["status_error"]]],
    )
    base_layout(fig_rate, C, h=320)
    fig_rate.update_layout(
        xaxis=dict(title="Source", gridcolor=C["bg_hover"], linecolor=C["border"],
                   tickfont=dict(color=C["text_primary"], size=12)),
        yaxis=dict(title="Fraud Rate (%)", gridcolor=C["bg_hover"],
                   linecolor=C["border"], rangemode="tozero",
                   tickfont=dict(color=C["text_tertiary"])),
        coloraxis_showscale=False,
    )
    fig_rate.update_traces(
        marker_line_width=0,
        hovertemplate="<b>%{x}</b><br>Fraud Rate: %{y:.2f}%<extra></extra>",
    )

    fig_vol = go.Figure([
        go.Bar(name="Safe", x=src["label"], y=src["safe"],
               marker_color=C["status_success"], marker_line_width=0),
        go.Bar(name="Fraud", x=src["label"], y=src["fraud"],
               marker_color=C["status_error"], marker_line_width=0),
    ])
    fig_vol.update_layout(barmode="group", bargap=0.25, bargroupgap=0.05)
    base_layout(fig_vol, C, h=300)
    fig_vol.update_layout(
        xaxis=dict(tickfont=dict(color=C["text_primary"], size=12)),
        yaxis=dict(title="Count"),
    )

    tbl = src[["label", "total", "fraud", "fraud_rate"]].copy()
    tbl.columns = ["Source", "Total", "Fraud", "Fraud Rate (%)"]
    tbl["Total"] = tbl["Total"].apply(lambda x: f"{x:,}")
    tbl["Fraud"] = tbl["Fraud"].apply(lambda x: f"{x:,}")
    tbl["Fraud Rate (%)"] = tbl["Fraud Rate (%)"].apply(lambda x: f"{x:.2f}%")

    return html.Div(children=[
        html.Div(style={
            "background": C["bg_card"],
            "border": f"1px solid {C['border']}",
            "borderLeft": f"4px solid {C['status_warning']}",
            "borderRadius": "12px", "padding": "18px 22px", "marginBottom": "20px",
            "boxShadow": f"0 2px 12px {C['shadow']}",
        }, children=[
            html.Div(style={"display": "flex", "alignItems": "center", "gap": "10px", "marginBottom": "8px"},
                     children=[
                         html.H3("1970 Epoch Anomaly Detected", style={
                             "color": C["status_warning"], "fontSize": "15px",
                             "margin": "0", "fontWeight": "700",
                         }),
                         html.Span("DATA QUALITY", style={
                             "display": "inline-block", "padding": "2px 9px",
                             "borderRadius": "99px", "fontSize": "10px", "fontWeight": "700",
                             "background": "rgba(245,158,11,0.12)",
                             "color": C["status_warning"],
                             "border": f"1px solid {C['status_warning']}",
                             "letterSpacing": "0.05em",
                         }),
                     ]),
            html.P(
                "IEEE-CIS transactions with Unix epoch timestamps (pre-2018) must be removed "
                "to prevent temporal leakage. These are null/default timestamp artifacts.",
                style={"color": C["text_secondary"], "fontSize": "13px",
                       "lineHeight": "1.7", "margin": "0 0 10px"},
            ),
            html.Div(children=[
                pill("Filter: timestamp < 2018-01-01"),
                pill("~2.3% of IEEE source affected"),
                pill("Action: splitter.py — Phase 5"),
            ]),
        ]),

        section_hdr("Fraud Rate by Source", C),
        card([dcc.Graph(figure=fig_rate, config={"displayModeBar": False})], C),

        section_hdr("Transaction Volume by Source", C),
        card([dcc.Graph(figure=fig_vol, config={"displayModeBar": False})], C),

        section_hdr("Source Statistics", C),
        card([
            dash_table.DataTable(
                data=tbl.to_dict("records"),
                columns=[{"name": c, "id": c} for c in tbl.columns],
                style_cell={
                    "backgroundColor": C["bg_card"], "color": C["text_primary"],
                    "border": f"1px solid {C['border']}", "padding": "11px 15px",
                    "fontFamily": "'DM Mono', monospace", "fontSize": "12px",
                    "textAlign": "left",
                },
                style_header={
                    "backgroundColor": C["brand_primary"], "color": C["text_primary"],
                    "fontWeight": "600", "border": f"1px solid {C['border']}",
                    "fontFamily": "'DM Sans', sans-serif", "fontSize": "11px",
                    "letterSpacing": "0.06em", "textTransform": "uppercase",
                },
                style_data_conditional=[
                    {"if": {"row_index": "odd"}, "backgroundColor": C["bg_surface"]},
                ],
            ),
        ], C),
    ])


def error_screen(msg, C=DARK):
    return html.Div(style={"padding": "60px", "textAlign": "center"}, children=[
        html.H2("Callback Error", style={"color": C["status_error"], "marginBottom": "12px"}),
        html.Pre(msg, style={
            "color": C["text_secondary"], "fontSize": "12px",
            "fontFamily": "'DM Mono', monospace", "textAlign": "left",
            "background": C["bg_surface"], "padding": "16px",
            "borderRadius": "8px", "overflowX": "auto", "whiteSpace": "pre-wrap",
        }),
    ])


# ─── App Setup ────────────────────────────────────────────────────────────────
app = dash.Dash(__name__, suppress_callback_exceptions=True)
app.title = "VIGILANT — EDA Dashboard"

app.index_string = """<!DOCTYPE html>
<html>
  <head>
    {%metas%}
    <title>{%title%}</title>
    {%favicon%}
    {%css%}
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@300;400;500;600;700&family=DM+Mono:wght@400;500&display=swap" rel="stylesheet">
    <style>
      *, *::before, *::after { box-sizing: border-box; }
      body { margin: 0; padding: 0; font-family: 'DM Sans', sans-serif; }
      ::-webkit-scrollbar { width: 6px; }
      ::-webkit-scrollbar-thumb { background: #334155; border-radius: 3px; }
      @keyframes fadeUp {
        from { opacity: 0; transform: translateY(10px); }
        to   { opacity: 1; transform: translateY(0); }
      }
      .tab-anim { animation: fadeUp 0.25s ease forwards; }
      .tab-btn {
        padding: 9px 18px; border-radius: 8px; cursor: pointer;
        font-size: 13px; font-weight: 500; border: 1px solid transparent;
        background: transparent; color: #94A3B8;
        font-family: 'DM Sans', sans-serif;
        transition: all 0.18s ease;
      }
      .tab-btn:hover { background: #334155; color: #F8FAFC; }
      .tab-btn.active {
        background: #1E293B; color: #F8FAFC;
        border-color: #5B4BFF;
        box-shadow: 0 0 0 1px #5B4BFF, 0 3px 14px rgba(91,75,255,0.22);
      }
      .theme-btn {
        padding: 7px 14px; border-radius: 8px; cursor: pointer;
        background: #1E293B; border: 1px solid #1F2937;
        color: #94A3B8; font-family: 'DM Sans', sans-serif;
        font-size: 12px; font-weight: 500; transition: all 0.18s ease;
      }
      .theme-btn:hover { background: #5B4BFF; color: #fff; border-color: #5B4BFF; }
      .row-pill {
        padding: 4px 12px; border-radius: 99px;
        background: rgba(16,185,129,0.12); border: 1px solid rgba(16,185,129,0.3);
        color: #10B981; font-family: 'DM Mono', monospace; font-size: 11px;
      }
    </style>
  </head>
  <body>
    {%app_entry%}
    {%config%}
    {%scripts%}
    {%renderer%}
  </body>
</html>"""

row_count = f"{len(DF_FULL):,} rows" if not DF_FULL.empty else "No data"

app.layout = html.Div(
    style={"minHeight": "100vh", "background": DARK["bg_main"],
           "fontFamily": "'DM Sans', sans-serif"},
    children=[
        dcc.Store(id="store-theme", data="dark"),

        # Header
        html.Div(style={
            "background": f"linear-gradient(135deg, {DARK['brand_primary']} 0%, #0D2444 100%)",
            "padding": "0 32px", "height": "62px",
            "borderBottom": f"1px solid {DARK['border']}",
            "display": "flex", "alignItems": "center",
            "justifyContent": "space-between",
            "position": "sticky", "top": "0", "zIndex": "100",
            "boxShadow": "0 4px 20px rgba(0,0,0,0.5)",
        }, children=[
            html.Div(style={"display": "flex", "alignItems": "center", "gap": "14px"}, children=[
                html.Div(style={
                    "width": "34px", "height": "34px", "borderRadius": "9px",
                    "background": "linear-gradient(135deg, #5B4BFF, #22D3EE)",
                    "display": "flex", "alignItems": "center", "justifyContent": "center",
                    "boxShadow": "0 0 14px rgba(91,75,255,0.5)", "flexShrink": "0",
                }, children=[html.Span("V", style={"color": "#fff", "fontWeight": "800", "fontSize": "16px"})]),
                html.Span("VIGILANT", style={
                    "color": DARK["text_primary"], "fontSize": "19px",
                    "fontWeight": "800", "letterSpacing": "0.06em",
                }),
                html.Span("EDA Dashboard", style={
                    "color": DARK["brand_accent"], "fontSize": "19px", "fontWeight": "300",
                }),
                html.Span("Phase 4", style={
                    "background": "rgba(91,75,255,0.15)",
                    "border": "1px solid rgba(91,75,255,0.4)",
                    "borderRadius": "99px", "padding": "2px 11px",
                    "color": DARK["brand_accent"], "fontSize": "11px",
                    "fontWeight": "600", "letterSpacing": "0.05em",
                }),
            ]),
            html.Div(style={"display": "flex", "alignItems": "center", "gap": "10px"}, children=[
                html.Span(row_count, className="row-pill"),
                html.Button("Light Mode", id="btn-theme", n_clicks=0, className="theme-btn"),
            ]),
        ]),

        # Tab Nav
        html.Div(style={
            "background": DARK["bg_surface"],
            "padding": "10px 32px",
            "borderBottom": f"1px solid {DARK['border']}",
            "display": "flex", "alignItems": "center",
        }, children=[
            dcc.Tabs(
                id="main-tabs",
                value="overview",
                style={"display": "flex", "gap": "4px", "alignItems": "center", "height": "auto", "border": "none"},
                children=[
                    dcc.Tab(label="Macro Overview", value="overview", 
                            className="tab-btn", selected_className="tab-btn active"),
                    dcc.Tab(label="Financial Distributions", value="financial", 
                            className="tab-btn", selected_className="tab-btn active"),
                    dcc.Tab(label="Source & Temporal", value="source", 
                            className="tab-btn", selected_className="tab-btn active"),
                ]
            ),
            html.Div(style={"flex": "1"}),
            html.Span("VIGILANT ML v4.0", style={
                "color": DARK["text_tertiary"], "fontSize": "11px",
                "fontFamily": "'DM Mono', monospace", "letterSpacing": "0.04em",
            }),
        ]),

        # Content area
        html.Div(id="tab-content", className="tab-anim",
                 style={"padding": "26px 32px", "maxWidth": "1600px", "margin": "0 auto"},
                 children=build_overview(DF_FULL, DARK) if not DF_FULL.empty else error_screen(f"No data found at:\n{DATA_PATH}", DARK)),
    ]
)


# ─── Callbacks ────────────────────────────────────────────────────────────────

@app.callback(
    Output("store-theme", "data"),
    Output("btn-theme", "children"),
    Input("btn-theme", "n_clicks"),
    State("store-theme", "data"),
    prevent_initial_call=True,
)
def cb_toggle_theme(n_clicks, current):
    try:
        new = "light" if current == "dark" else "dark"
        return new, ("Light Mode" if new == "dark" else "Dark Mode")
    except Exception:
        return "dark", "Light Mode"


@app.callback(
    Output("tab-content", "children"),
    Input("main-tabs", "value"),
    Input("store-theme", "data"),
    prevent_initial_call=True
)
def cb_render(active, theme):
    try:
        active = active or "overview"
        theme = theme or "dark"
        C = DARK if theme == "dark" else LIGHT
        df = DF_FULL

        if df.empty:
            return error_screen(f"No data found at:\n{DATA_PATH}", C)

        if active == "overview":
            return build_overview(df, C)
        elif active == "financial":
            return build_financial(df, DF_SAMPLE, C)
        elif active == "source":
            return build_source(df, C)
        else:
            return html.P("Unknown tab", style={"color": C["text_secondary"]})

    except Exception:
        tb = traceback.format_exc()
        print(f"[cb_render CRASH]\n{tb}")
        return error_screen(tb, DARK)


if __name__ == "__main__":
    app.run(debug=True, port=8085)