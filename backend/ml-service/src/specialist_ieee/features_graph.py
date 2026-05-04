import networkx as nx
import pandas as pd

class GraphEngineer:
    """Extracts PageRank centralities from historical bipartite graphs."""
    
    def __init__(self):
        self.pagerank_scores = {}
        
    def fit(self, train_df: pd.DataFrame, source_col: str = 'card1', target_col: str = 'P_emaildomain'):
        edges_df = train_df[[source_col, target_col]].dropna().drop_duplicates()
        G = nx.Graph()
        
        nodes_src = [f"SRC_{x}" for x in edges_df[source_col].unique()]
        nodes_tgt = [f"TGT_{x}" for x in edges_df[target_col].unique()]
        
        G.add_nodes_from(nodes_src, bipartite=0)
        G.add_nodes_from(nodes_tgt, bipartite=1)
        G.add_edges_from([(f"SRC_{r[source_col]}", f"TGT_{r[target_col]}") for _, r in edges_df.iterrows()])
        
        self.pagerank_scores = nx.pagerank(G, alpha=0.85)
        
    def transform(self, df: pd.DataFrame, col: str, prefix: str) -> list:
        keys = [f"{prefix}_{x}" if pd.notna(x) else f"{prefix}_UNK" for x in df[col]]
        return [self.pagerank_scores.get(k, 0.0) for k in keys]
