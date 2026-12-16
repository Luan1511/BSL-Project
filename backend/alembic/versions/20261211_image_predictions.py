"""Allow image predictions before an operator registers or confirms a batch."""
import sqlalchemy as sa
from alembic import op

revision = '20261211_image_predictions'
down_revision = '20261211_coordinates'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('images', sa.Column('analysis_requested', sa.Boolean(), server_default=sa.false(), nullable=False))
    op.alter_column('batch_observations', 'batch_id', nullable=True)


def downgrade():
    # Preserve unassigned predictions. An operator must export or resolve them first.
    op.alter_column('batch_observations', 'batch_id', nullable=False)
    op.drop_column('images', 'analysis_requested')
