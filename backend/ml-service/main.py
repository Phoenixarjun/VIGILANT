import argparse
import sys
from src.specialist_cc.train_pipeline import run_pipeline as run_cc_pipeline
from src.specialist_ieee.train_pipeline import run_pipeline as run_ieee_pipeline

def main():
    parser = argparse.ArgumentParser(description="VIGILANT ML Service CLI")
    parser.add_argument(
        "--pipeline", 
        type=str, 
        required=True, 
        choices=["cc", "ieee"],
        help="The pipeline to run: 'cc' for Credit Card or 'ieee' for IEEE-CIS."
    )
    
    args = parser.parse_args()
    
    if args.pipeline == "cc":
        print("Starting Specialist CC Pipeline...")
        run_cc_pipeline()
    elif args.pipeline == "ieee":
        print("Starting Specialist IEEE Pipeline...")
        run_ieee_pipeline()
    else:
        print(f" Unknown pipeline: {args.pipeline}")
        sys.exit(1)

if __name__ == "__main__":
    main()
