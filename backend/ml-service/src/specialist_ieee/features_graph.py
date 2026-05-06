import networkx as nx
import pandas as pd

class GraphEngineer:
    """
    Extracts leak-free bipartite graph topology features (Card <-> Email domain).
    Implements the exact approach from research notebook Cell 11.

    Must be fit() on training data ONLY, then transform() applied to both train and val
    to ensure no data leakage via shared graph structure.
    """

    def __init__(self):
        self.pagerank_scores: dict = {}
        self.degree_centrality: dict = {}

    def fit(self, train_df: pd.DataFrame):
        """
        Build an undirected bipartite graph from (card1, P_emaildomain) pairs
        seen ONLY in the training set, compute PageRank and degree centrality.
        """
        print("Constructing Leak-Free Bipartite Graph (Card <-> Email)...")

        edges_df = (
            train_df[["card1", "P_emaildomain"]]
            .dropna()
            .drop_duplicates()
        )

        G = nx.Graph()

        # Prefix nodes to prevent integer/string key collisions
        nodes_card  = [f"C_{x}" for x in edges_df["card1"].unique()]
        nodes_email = [f"E_{x}" for x in edges_df["P_emaildomain"].unique()]

        G.add_nodes_from(nodes_card,  bipartite=0)
        G.add_nodes_from(nodes_email, bipartite=1)

        edge_list = [
            (f"C_{row['card1']}", f"E_{row['P_emaildomain']}")
            for _, row in edges_df.iterrows()
        ]
        G.add_edges_from(edge_list)

        print("Calculating PageRank and Degree Centrality...")
        self.pagerank_scores    = nx.pagerank(G, alpha=0.85)
        self.degree_centrality  = nx.degree_centrality(G)

        return self

    def transform(self, df: pd.DataFrame) -> pd.DataFrame:
        """
        Map graph topology features onto any dataset. Unknown nodes default to 0.
        """
        df = df.copy()

        # Card1 topology
        card_keys = [f"C_{x}" if pd.notna(x) else "C_UNK" for x in df["card1"]]
        df["card1_pagerank"] = [self.pagerank_scores.get(k, 0.0)   for k in card_keys]
        df["card1_degree"]   = [self.degree_centrality.get(k, 0.0) for k in card_keys]

        # Email domain topology
        email_keys = [f"E_{x}" if pd.notna(x) else "E_UNK" for x in df["P_emaildomain"]]
        df["email_pagerank"] = [self.pagerank_scores.get(k, 0.0)   for k in email_keys]
        df["email_degree"]   = [self.degree_centrality.get(k, 0.0) for k in email_keys]

        return df
