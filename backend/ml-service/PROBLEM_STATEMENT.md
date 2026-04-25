# VIGILANT: Machine Learning Problem Formulation

## 1. Business Objective
VIGILANT is a real-time fraud detection engine. The ML model must predict the probability that an incoming transaction is fraudulent before it is processed.

## 2. Mathematical Framing
* **Problem Type:** Binary Classification (0 = Safe, 1 = Fraud).
* **Data Characteristics:** Tabular, Temporal, Extreme Class Imbalance (Target fraud rate: ~0.5% - 2%).
* **Latency Constraint:** Inference must complete in `< 20ms` (ONNX/Triton requirement).

## 3. Evaluation Metrics (Crucial)
* **Primary Metric: PR-AUC (Precision-Recall Area Under Curve).** Because 99% of data is Safe, ROC-AUC and Accuracy are dangerously misleading. PR-AUC evaluates how well we identify the rare fraud cases without flagging too many safe users.
* **Business Thresholds:** * **Recall > 0.90:** We must catch at least 90% of actual fraud.
    * **Precision > 0.85:** We cannot decline too many legitimate customers (False Positives cost revenue and trust).
* **The Baseline Floor:** A dummy classifier predicting `0` (Safe) yields ~0.005 PR-AUC. Every model must absolutely shatter this baseline.